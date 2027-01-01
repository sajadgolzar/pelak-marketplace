#!/usr/bin/env python3
"""Source-only staging of reviewed PELAK public source; never activates or modifies live W."""
import argparse, collections, copy, difflib, hashlib, json, os, re, shutil, subprocess, tempfile, urllib.parse
from pathlib import Path, PurePosixPath
H=lambda b:hashlib.sha256(b).hexdigest()
HEX=re.compile(r'[0-9a-f]{64}')
GIT=re.compile(r'[0-9a-f]{40}')
ROOT=Path(__file__).resolve().parent
REPO='sajadgolzar/pelak-marketplace'
BASE='490c7d011bb911c46ead7d0116c779aa17750fac'
HOME='pelak-category-home.js'
LIVE='pelak-category-live.js'
PAGES={f'{x}/index.html' for x in ['all','businesses','motorcycles','newspaper','parts','property','services','wanted-cars']}
STARTUP={'index.html','pelak-startup-intro.js','pelak-sw.js',HOME}
SSR={'pelak-public-ads.mjs','pelak-market-public.mjs'}
URGENT=STARTUP|PAGES|{LIVE}
FULL=URGENT|{'pelak-public-card-core.js','pelak-public-detail-gallery.js'}|SSR
DOMESTIC=re.compile(rb'<script\b[^>]*\bid=["\'][^"\']*runtime[^"\']*["\'][^>]*>.*?</script>',re.S|re.I)
TOKENS=re.compile(rb'(?:sb_publishable_[A-Za-z0-9_-]+|sb_secret_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)')
SEO=(re.compile(rb'<meta[^>]*(?:description|og:|twitter:)[^>]*>',re.I),re.compile(rb'<title>.*?</title>',re.S|re.I),re.compile(rb'<link[^>]*canonical[^>]*>',re.I),re.compile(rb'<script[^>]*application/ld\+json[^>]*>.*?</script>',re.S|re.I),re.compile(rb'<header\b[^>]*>.*?</header>',re.S|re.I))
def ck(ok,msg):
 if not ok: raise ValueError(msg)
def file(root,path):
 pos=PurePosixPath(path);ck(not pos.is_absolute() and pos.parts and not {'..','.'}&set(pos.parts),'Unsafe path')
 p=root
 for part in pos.parts:
  p=p/part;ck(not p.is_symlink(),'Symlink rejected: '+path)
 ck(p.is_file(),'Missing file: '+path);return p
def verify(w,sha):
 ck(w.is_dir() and not w.is_symlink() and (w/'served').is_dir() and not (w/'served').is_symlink(),'Invalid W')
 raw=file(w,'manifest.json').read_bytes();ck(H(raw)==sha,'Exact W manifest mismatch')
 m=json.loads(raw);ck(isinstance(m,list) and m,'Bad manifest');d={}
 for e in m:
  p=e.get('path');ck(isinstance(p,str) and p.startswith('/') and p not in d,'Bad manifest path')
  a=file(w/'served',p[1:]).read_bytes();ck(H(a)==e.get('sha256') and len(a)==e.get('bytes'),'Invalid asset: '+p);d[p]=e
 return raw,m,d
def block(a,id,tag):
 pat=rb'<'+tag+rb'\b[^>]*\bid="'+id+rb'"[^>]*>.*?</'+tag+rb'>'
 m=re.findall(pat,a,re.S);ck(len(m)==1,'Missing/duplicate public source block: '+id.decode());return m[0]
def exact_ops(a,ops,label):
 cur=a
 for i,(old,new) in enumerate(ops,1):
  ck(old and old!=new and cur.count(old)==1,f'{label}: anchor {i} matches {cur.count(old)}; stop')
  cur=cur.replace(old,new,1)
 return cur
def line_edits(a,b,label):
 aa=a.splitlines(keepends=True);bb=b.splitlines(keepends=True);ops=[]
 for tag,i,j,x,y in difflib.SequenceMatcher(None,aa,bb,autojunk=False).get_opcodes():
  if tag=='equal':continue
  before=b''.join(aa[i:j]);after=b''.join(bb[x:y]);l=r=0
  while not before or a.count(before)!=1:
   if i-l>0:l+=1;before=aa[i-l]+before;after=aa[i-l]+after
   if before and a.count(before)==1:break
   if j+r<len(aa):before+=aa[j+r];after+=aa[j+r];r+=1
   ck(not(i-l==0 and j+r==len(aa) and a.count(before)!=1),label+': unanchored source edit')
  ops.append((before,after))
 ck(exact_ops(a,ops,label)==b,label+': source reconstruction not exact')
 return ops
def protected(path,a,b):
 ck(collections.Counter(TOKENS.findall(a))==collections.Counter(TOKENS.findall(b)),path+': token changed')
 if path.endswith('.html'):
  ck(DOMESTIC.findall(a)==DOMESTIC.findall(b),path+': Runtime block changed')
  for pattern in SEO:ck(pattern.findall(a)==pattern.findall(b),path+': protected SEO/header changed')
def curl(url,target,maxbytes):
 cmd=['curl','-q','--fail','--silent','--show-error','--connect-timeout','10','--max-time','40','--retry','2','--retry-delay','1','--retry-max-time','85','--proto','=https','--tlsv1.2','--compressed','--header','User-Agent: PELAK-public-source-stage','--max-filesize',str(maxbytes),'--output',str(target),'--write-out','%{http_code}',url]
 r=subprocess.run(cmd,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
 ck(r.returncode==0 and r.stdout.strip()=='200','Public source unavailable; stop')
def ancestry(base,head,tmp):
 ck(GIT.fullmatch(base) and (head=='main' or GIT.fullmatch(head)),'Invalid commit')
 dest=tmp/'compare.json';curl(f'https://api.github.com/repos/{REPO}/compare/{base}...{head}?per_page=1',dest,4000000)
 j=json.loads(dest.read_bytes());ck(j.get('status') in ('ahead','identical') and j.get('behind_by')==0 and j.get('base_commit',{}).get('sha')==base and j.get('merge_base_commit',{}).get('sha')==base,'Candidate not ancestor on public main')
REVIEWED='74656570d2729d5ab6e8c6e1c76d1b183c67bbeb'
ALLOWED=PAGES|{'index.html',LIVE,'pelak-public-card-core.js','pelak-public-detail-gallery.js'}|SSR
def derive(path,a,b):
 if path in PAGES:
  ops=[(b'pelak-category-live.js?v=81',b'pelak-category-live.js?v=82')]
 elif path=='index.html':
  core=b'pelak-public-card-core'
  ops=[(block(a,core,b'script'),block(b,core,b'script')),(b'pelak-category-live.js?v=81',b'pelak-category-live.js?v=82'),(b'pelak-category-home.js?v=81',b'pelak-category-home.js?v=82')]
  residual=line_edits(exact_ops(a,ops,path),b,path+' residual')
  ck(len(residual)==1 and b'Reuse a cover' in residual[0][0],'Unexpected index residual')
  ops.extend(residual)
 else:
  ops=line_edits(a,b,path)
 ck(exact_ops(a,ops,path)==b,path+': source mismatch')
 return ops
def apply(path,old,a,b):
 if path in PAGES|SSR|{'index.html'}: candidate=exact_ops(old,derive(path,a,b),path)
 else:
  ck(old==a,path+': active source differs; stop');candidate=b
 ck(old!=candidate,path+': no delta')
 protected(path,old,candidate)
 return candidate
def fetch_sources(meta,root):
 for path,r in sorted(meta.items()):
  for role,ref in [('old',BASE),('new',REVIEWED)]:
   dest=root/role/path;dest.parent.mkdir(parents=True,exist_ok=True)
   curl(f'https://raw.githubusercontent.com/{REPO}/{ref}/'+urllib.parse.quote(path,safe='/'),dest,3000000)
   data=file(root/role,path).read_bytes();ck(H(data)==r[role+'_sha256'],path+': public source hash mismatch')
 return root
def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('--input',required=True,type=Path);p.add_argument('--manifest-sha256',required=True)
 p.add_argument('--output',type=Path);p.add_argument('--ssr-input',type=Path);p.add_argument('--ssr-output',type=Path)
 p.add_argument('--ssr-ads-sha256');p.add_argument('--ssr-market-sha256')
 p.add_argument('--source-metadata-sha256',required=True);p.add_argument('--merged-commit',required=True)
 p.add_argument('--confirm-merged-tree-reviewed',required=True,choices=['YES'])
 x=p.parse_args();os.umask(0o077)
 ck(HEX.fullmatch(x.manifest_sha256),'Exact runtime baseline hash required');ck(GIT.fullmatch(x.merged_commit),'Exact merged SHA required')
 meta_bytes=file(ROOT,'meta.json').read_bytes();ck(H(meta_bytes)==x.source_metadata_sha256,'Metadata mismatch')
 meta=json.loads(meta_bytes);ck(set(meta)==ALLOWED,'Unexpected changed source path')
 raw,m,d=verify(x.input,x.manifest_sha256)
 with tempfile.TemporaryDirectory(prefix='.pelak-gallery-source-') as td:
  src=Path(td)
  ancestry(REVIEWED,x.merged_commit,src);ancestry(x.merged_commit,'main',src)
  fetch_sources(meta,src)
  return build(x,meta,raw,m,d,src)
def build(x,meta,raw,m,d,src):
 ssr_present={p for p in SSR if '/'+p in d};ck(not ssr_present or ssr_present==SSR,'Partial SSR manifest')
 if not ssr_present:
  hashes={'pelak-public-ads.mjs':x.ssr_ads_sha256,'pelak-market-public.mjs':x.ssr_market_sha256}
  ck(x.ssr_input is not None and x.ssr_input.is_dir() and all(v and HEX.fullmatch(v) for v in hashes.values()),'Separate exact SSR hashes required')
  if x.output:ck(x.ssr_output is not None,'Separate SSR output required')
 else: ck(not any((x.ssr_input,x.ssr_output,x.ssr_ads_sha256,x.ssr_market_sha256)),'Unexpected SSR options')
 changes={};ssr_changes={};result=[]
 for path,r in sorted(meta.items()):
  a=file(src/'old',path).read_bytes();b=file(src/'new',path).read_bytes()
  ck(H(a)==r['old_sha256'] and H(b)==r['new_sha256'],path+': source hash mismatch')
  separate=path in SSR and not ssr_present
  if separate:
   old=file(x.ssr_input,path).read_bytes();ck(H(old)==hashes[path],path+': active SSR hash mismatch')
  else:
   ck('/'+path in d,'Missing W path '+path);old=file(x.input/'served',path).read_bytes()
  c=apply(path,old,a,b)
  (ssr_changes if separate else changes)[path]=c
  result.append({'path':path,'old_sha256':H(old),'new_sha256':H(c),'bytes':len(c),'separate_ssr':separate})
 nm=copy.deepcopy(m);nd={e['path']:e for e in nm}
 for path,b in changes.items():nd['/'+path].update(sha256=H(b),bytes=len(b))
 for k,v in d.items():
  if k[1:] not in changes:ck(nd[k]==v,k+': unrelated metadata changed')
 nr=json.dumps(nm,ensure_ascii=False,separators=(',',':')).encode()
 ck(len(nm)==len(m),'Manifest count changed')
 ck(changes['index.html'].count(b'pelak-category-live.js?v=82')==1 and changes['index.html'].count(b'pelak-category-home.js?v=82')==1,'Unexpected index version count')
 for pth in PAGES:ck(changes[pth].count(b'pelak-category-live.js?v=82')==1,pth+': version count')
 ck('/'+HOME in d,'Missing unchanged home bundle')
 for out,source in ((x.output,x.input),(x.ssr_output,x.ssr_input)):
  if out:ck(not out.exists() and not out.is_symlink() and out.parent.is_dir() and out.resolve()!=source.resolve() and source.resolve() not in out.resolve().parents,'Output invalid')
 if x.output and x.ssr_output:ck(x.output.resolve()!=x.ssr_output.resolve() and x.output.resolve() not in x.ssr_output.resolve().parents and x.ssr_output.resolve() not in x.output.resolve().parents,'Output overlap')
 if x.output:
  with tempfile.TemporaryDirectory(prefix='.pelak-gallery-private-',dir=x.output.parent) as td:
   q=Path(td)/'candidate';shutil.copytree(x.input,q,symlinks=True)
   for path,b in changes.items():file(q/'served',path).write_bytes(b)
   file(q,'manifest.json').write_bytes(nr);verify(q,H(nr));os.rename(q,x.output)
 if x.ssr_output:
  with tempfile.TemporaryDirectory(prefix='.pelak-gallery-ssr-',dir=x.ssr_output.parent) as td:
   q=Path(td)/'candidate';q.mkdir()
   for path,b in ssr_changes.items():(q/path).write_bytes(b)
   os.rename(q,x.ssr_output)
 print(json.dumps({'status':'PRIVATE_STAGE_ONLY' if x.output else 'DRY_RUN_ONLY','reviewed_head':REVIEWED,'merged_commit_verified_ancestor':x.merged_commit,'old_manifest_sha256':H(raw),'new_manifest_sha256':H(nr),'assets':len(nm),'changed_count':len(changes),'changes':result},ensure_ascii=False,indent=2))
if __name__=='__main__':
 try:main()
 except (ValueError,OSError) as e:raise SystemExit(str(e))
