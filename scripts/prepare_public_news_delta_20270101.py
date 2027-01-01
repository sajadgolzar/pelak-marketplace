#!/usr/bin/env python3
"""Fetch exact public news files and verify a private staging copy; never activate it."""
import argparse,concurrent.futures,hashlib,json,os,re,shutil,tempfile,time,urllib.parse,urllib.request
from pathlib import Path,PurePosixPath
H=lambda b:hashlib.sha256(b).hexdigest()
REPO='sajadgolzar/pelak-marketplace'
OLD_REF='0c7ad6aec8e1fead41d566b447c95463a947c481'
NEW_REF='c51fa252bfac9aeb091b283c35c2a1f7e861d4ee'
# Exact public source hashes and byte lengths: old SHA, new SHA, old bytes, new bytes.
PINNED={'news/entries.json': ['9b144744fcced5047319290549d42c34336f361fe6cda6f93025eb99eee08d6b', '97552f41a34622b971f66505ac1b7c049a6ab02ac117be82b7a83a86550bfbe9', 32221, 35342], 'news/index.html': ['52c4ed31a34e7e49615c6c2c68ae88302330f770ce65fddc7df320c4ccb37b94', '7efd17fe8b3167b8cf736a2a598378739e5f7ec7124714b076d51d18f278b21f', 33674, 36699], 'sitemap.xml': ['dea04e8adc11aedf12840be4929419ea2a7d5755cdb97cfa4c87104d3e985836', '6cdf18e7884d7d0e6506deafbceb6a99a4839a66a43f0d9a4fd5e27150e903fe', 19639, 19639]}
DOMESTIC=re.compile(rb'<script\b[^>]*\bid=["\']pelak-private-domestic-runtime["\'][^>]*>.*?</script><meta name="referrer" content="no-referrer">',re.I|re.S)
def check(ok,msg):
 if not ok:raise ValueError(msg)
def rel(p):
 q=PurePosixPath(p);check(not q.is_absolute() and q.parts and not {'..','.'}&set(q.parts),'Unsafe path');return q
def path(root,p):
 q=root
 for part in rel(p).parts:
  q=q/part;check(not q.is_symlink(),'Symlink rejected: '+p)
 return q
def file(root,p):
 q=path(root,p);check(q.is_file(),'Missing: '+p);return q
def verify(w,sha):
 check(w.is_dir() and not w.is_symlink(),'Invalid input root')
 check((w/'served').is_dir() and not (w/'served').is_symlink(),'Invalid served root')
 raw=file(w,'manifest.json').read_bytes();check(H(raw)==sha,'Input manifest SHA mismatch')
 m=json.loads(raw);check(isinstance(m,list) and m,'Invalid manifest shape');d={}
 for e in m:
  p=e.get('path');check(isinstance(p,str) and p.startswith('/') and p not in d,'Invalid/duplicate manifest path')
  body=file(w/'served',p[1:]).read_bytes();check(H(body)==e.get('sha256') and len(body)==e.get('bytes'),'Manifest mismatch: '+p);d[p]=e
 return m,d
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None
def fetch_one(cache,p,meta):
 _,sha,_,n=meta
 q=path(cache,p);q.parent.mkdir(parents=True,exist_ok=True)
 # Re-check after creating parents; no external cache paths or symlinks.
 q=path(cache,p)
 if q.exists():
  b=q.read_bytes();check(len(b)==n and H(b)==sha,'Cached file mismatch: '+p);return b
 url='https://raw.githubusercontent.com/'+REPO+'/'+NEW_REF+'/'+urllib.parse.quote(p,safe='/')
 for attempt in range(3):
  try:
   opener=urllib.request.build_opener(NoRedirect())
   with opener.open(urllib.request.Request(url,headers={'User-Agent':'PELAK-public-source-verifier/1','Accept-Encoding':'identity'}),timeout=25) as r:
    check(r.status==200 and r.geturl()==url,'Unexpected public response')
    b=r.read(n+1)
   check(len(b)==n and H(b)==sha,'Public source mismatch: '+p)
   with tempfile.NamedTemporaryFile(prefix='.download-',dir=q.parent,delete=False) as f:
    f.write(b);tmp=Path(f.name)
   try:
    check(not q.exists() and not q.is_symlink(),'Cache changed during retrieval: '+p)
    os.replace(tmp,q)
   finally:
    if tmp.exists():tmp.unlink()
   return b
  except (OSError,urllib.error.URLError):
   if attempt==2:raise
   time.sleep(attempt+1)
def transform(p,a,b,meta):
 oldsha,newsha,oldn,newn=meta
 check(H(b)==newsha and len(b)==newn,'New file mismatch: '+p)
 if H(a)==oldsha and len(a)==oldn:return b,'exact'
 if p.endswith('.html'):
  ms=list(DOMESTIC.finditer(a))
  if len(ms)==1:
   m=ms[0];bare=a[:m.start()]+a[m.end():]
   check(H(bare)==oldsha and len(bare)==oldn,'Unexpected adapted HTML: '+p)
   check(b.startswith(bare[:m.start()]),'Runtime insertion boundary changed: '+p)
   c=b[:m.start()]+m.group()+b[m.start():]
   check(DOMESTIC.findall(c)==[m.group()],'Runtime insertion was changed: '+p)
   return c,'preserved-insertion'
 raise ValueError('Source/served mismatch: '+p)
def apply(w,sha,cache,output,workers=4):
 check(set(PINNED)=={'news/entries.json','news/index.html','sitemap.xml'},'Invalid pinned manifest')
 check(re.fullmatch(r'[0-9a-f]{64}',sha),'Expected exact manifest SHA256')
 check(cache.is_dir() and not cache.is_symlink(),'Create a new or verified cache directory first')
 check(w.resolve()!=cache.resolve() and not (w.resolve() in cache.resolve().parents or cache.resolve() in w.resolve().parents),'Cache must not overlap input')
 m,d=verify(w,sha)
 # Verify exact paths before any network request.
 for p,meta in PINNED.items():
  check('/'+p in d,'Unmanifested changed path: '+p)
  a=file(w/'served',p).read_bytes()
  oldsha,_,oldn,_=meta
  if H(a)==oldsha and len(a)==oldn:continue
  ms=list(DOMESTIC.finditer(a)) if p.endswith('.html') else []
  check(len(ms)==1,'Unexpected prior source: '+p+' (must follow the exact price update)')
  mt=ms[0];bare=a[:mt.start()]+a[mt.end():]
  check(H(bare)==oldsha and len(bare)==oldn,'Unexpected prior adapted source: '+p)
 with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
  futures={pool.submit(fetch_one,cache,p,r):p for p,r in PINNED.items()}
  downloads={}
  for f in concurrent.futures.as_completed(futures):
   downloads[futures[f]]=f.result()
 changes={};preserved=0
 for p,meta in sorted(PINNED.items()):
  a=file(w/'served',p).read_bytes();b,mode=transform(p,a,downloads[p],meta)
  check(a!=b,'No effective change: '+p);changes[p]=b;preserved+=mode!='exact'
  d['/'+p].update(sha256=H(b),bytes=len(b))
 raw=json.dumps(m,ensure_ascii=False,separators=(',',':')).encode()
 if output:
  check(not output.exists() and not output.is_symlink() and output.parent.is_dir(),'Output must be a new private directory')
  check(output.resolve()!=w.resolve() and w.resolve() not in output.resolve().parents,'Output overlaps input')
  check(output.resolve()!=cache.resolve() and cache.resolve() not in output.resolve().parents,'Output overlaps cache')
  with tempfile.TemporaryDirectory(prefix='.news-stage-',dir=output.parent) as t:
   c=Path(t)/'candidate';shutil.copytree(w,c,symlinks=True)
   for p,b in changes.items():file(c/'served',p).write_bytes(b)
   file(c,'manifest.json').write_bytes(raw);verify(c,H(raw));check(not output.exists(),'Output appeared');os.rename(c,output)
 return {'status':'private-stage-only' if output else 'dry-run-only','old_source_ref':OLD_REF,'new_source_ref':NEW_REF,'input_manifest_sha256':sha,'output_manifest_sha256':H(raw),'changed_files':len(changes),'assets':len(m),'preserved_runtime_insertions':preserved,'new_news_sha256':H(changes['news/index.html'])}
def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('--input',type=Path,required=True);p.add_argument('--manifest-sha256',required=True)
 p.add_argument('--cache',type=Path,required=True);p.add_argument('--output',type=Path)
 p.add_argument('--workers',type=int,choices=[1,2,3,4],default=4)
 a=p.parse_args()
 try:print(json.dumps(apply(a.input,a.manifest_sha256,a.cache,a.output,a.workers),indent=2))
 except (ValueError,OSError) as e:raise SystemExit(str(e))
if __name__=='__main__':main()
