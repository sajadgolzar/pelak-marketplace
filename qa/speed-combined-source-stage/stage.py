#!/usr/bin/env python3
"""Source-only staging of reviewed PELAK public source; never activates or modifies live W."""
import argparse, collections, copy, difflib, hashlib, json, os, re, shutil, subprocess, tempfile, urllib.parse
from pathlib import Path, PurePosixPath
H=lambda b:hashlib.sha256(b).hexdigest()
HEX=re.compile(r'[0-9a-f]{64}')
GIT=re.compile(r'[0-9a-f]{40}')
ROOT=Path(__file__).resolve().parent
REPO='sajadgolzar/pelak-marketplace'
BASE='c8cd4beb2e78adbee726b87bf3f8d78d368810bb'
HOME='pelak-category-home.js'
LIVE='pelak-category-live.js'
PAGES={f'{x}/index.html' for x in ['all','businesses','motorcycles','newspaper','parts','property','services','wanted-cars']}
STARTUP={'index.html','pelak-startup-intro.js','pelak-sw.js',HOME}
SSR={'pelak-public-ads.mjs','pelak-market-public.mjs'}
URGENT=STARTUP|PAGES|{LIVE}
FULL=URGENT|{'pelak-public-card-core.js','pelak-public-detail-gallery.js'}|SSR
DOMESTIC=re.compile(rb'<script\b[^>]*\bid=["\']pelak-private-domestic-runtime["\'][^>]*>.*?</script>',re.S|re.I)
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
def derive(path,a,b,mode):
 if path in PAGES:
  old=b'pelak-category-live.js?v=78';new=b'pelak-category-live.js?v='+ (b'81' if mode=='urgent' else b'80');ops=[(old,new)]
 elif path=='index.html':
  # Avoid replacing the giant minified header/body line to remove the intro.
  gate=b'pelak-pwa-startup-gate';cover=b'pelak-pwa-startup-cover';intro=b'pelak-early-startup-intro';core=b'pelak-public-card-core';bootstrap=b'pelak-live-category-bootstrap'
  ops=[(block(a,gate,b'script'),block(b,gate,b'script')),(block(a,cover,b'style')+b'\n',b''),(block(a,intro,b'script'),b'')]
  if mode=='combined':ops.append((block(a,core,b'script'),block(b,core,b'script')))
  old=b'<script src="/pelak-category-live.js?v=78" defer></script>'
  new=re.findall(rb'<script src="/pelak-category-home\.js\?v=\d+" defer onerror="[^"]+"></script>',b);ck(len(new)==1,'Unexpected source bootstrap')
  ops.extend([(old,new[0]),(block(a,bootstrap,b'script'),block(b,bootstrap,b'script'))])
  mid=exact_ops(a,ops,path)
  if mode=='urgent':
   auth=[]
   for id in (b'sendOtpBtn',b'loginBtn',b'signupBtn'):
    before=b'id="'+id+b'" type=';auth.append((before,b'id="'+id+b'" disabled type='))
   for id in (b'phoneMessage',b'authMessage'):
    before=b'<div class="notice hidden" id="'+id+b'" role="status"></div>'
    after=b'<div class="notice" id="'+id+b'" role="status">'+'در حال آماده‌سازی اتصال ورود…'.encode()+b'</div>'
    auth.append((before,after))
   before=b'async function pelakLoadSdk(){';found=re.findall(rb'function pelakSetAuthConnectionState\(state\)\{.*?async function pelakLoadSdk\(\)\{',b,re.S);ck(len(found)==1,'Missing reviewed auth readiness helper');auth.append((before,found[0]))
   before=b"if(!window.supabase?.createClient){pelakPublicLoadState='error';msg('authMessage'";auth.append((before,b"if(!window.supabase?.createClient){pelakSetAuthConnectionState('failed');pelakPublicLoadState='error';msg('authMessage'"))
   # Domestic runtime may adapt the client initializer, but dispatch remains its exact readiness boundary.
   before=b"window.dispatchEvent(new Event('pelak:db-ready'));";auth.append((before,b"pelakSetAuthConnectionState('ready');window.dispatchEvent(new Event('pelak:db-ready'));"))
   before=b"}catch(e){pelakPublicLoadState='error';msg('authMessage','"+'خطا در راه‌اندازی اتصال:'.encode();auth.append((before,b"}catch(e){pelakSetAuthConnectionState('failed');pelakPublicLoadState='error';msg('authMessage','"+'خطا در راه‌اندازی اتصال:'.encode()))
   before=b"init().catch(e=>{const n=document.getElementById('authMessage');";auth.append((before,b"init().catch(e=>{if(!db)pelakSetAuthConnectionState('failed');const n=document.getElementById('authMessage');"))
   mid=exact_ops(mid,auth,path+' auth');ops.extend(auth);ck(mid==b,'Urgent auth source residual mismatch');residual=[]
  else:
   residual=line_edits(mid,b,path+' residual');ops.extend(residual)
  # Strict residual is only the reviewed gallery comment; startup-only has none.
  if mode in ('startup','urgent'):ck(mid==b,'Startup/urgent unexpected residual delta')
  else:
   ck(len(residual)<=1,'Combined unexpected residual changes')
 elif path=='pelak-sw.js':
  ops=[(b", '/pelak-startup-intro.js'",b''),(b"'/pelak-category-live.js',",b"'/pelak-category-live.js', '/pelak-category-home.js',")]
 else:ops=line_edits(a,b,path)
 ck(exact_ops(a,ops,path)==b,path+': exact public source delta mismatch')
 return ops
def protected(path,a,b):
 ck(collections.Counter(TOKENS.findall(a))==collections.Counter(TOKENS.findall(b)),path+': token changed')
 if path.endswith('.html'):
  ck(DOMESTIC.findall(a)==DOMESTIC.findall(b),path+': domestic runtime changed')
  for pattern in SEO:ck(pattern.findall(a)==pattern.findall(b),path+': protected SEO/header changed')
def curl(url,target,maxbytes):
 cmd=['curl','-q','--fail','--silent','--show-error','--connect-timeout','5','--max-time','25','--proto','=https','--tlsv1.2','--compressed','--header','User-Agent: PELAK-public-source-stage','--max-filesize',str(maxbytes),'--output',str(target),'--write-out','%{http_code}',url]
 r=subprocess.run(cmd,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
 ck(r.returncode==0 and r.stdout.strip()=='200','Public source unavailable; stop')
def ancestry(base,head,tmp):
 ck(GIT.fullmatch(base) and (head=='main' or GIT.fullmatch(head)),'Invalid commit')
 dest=tmp/'compare.json';curl(f'https://api.github.com/repos/{REPO}/compare/{base}...{head}?per_page=1',dest,4000000)
 j=json.loads(dest.read_bytes());ck(j.get('status') in ('ahead','identical') and j.get('behind_by')==0 and j.get('base_commit',{}).get('sha')==base and j.get('merge_base_commit',{}).get('sha')==base,'Candidate not ancestor on public main')
def assets(meta,commit,tmp):
 out={}
 for path,r in sorted(meta['paths'].items()):
  for role,ref in [('old',BASE),('new',commit)]:
   sha=r[role+'_sha256'];size=r[role+'_bytes']
   if sha is None:ck(role=='old' and path==HOME,'Unexpected new path');continue
   dest=tmp/role/path;dest.parent.mkdir(parents=True,exist_ok=True)
   curl(f'https://raw.githubusercontent.com/{REPO}/{ref}/'+urllib.parse.quote(path,safe='/'),dest,size+1024*1024)
   data=file(tmp/role,path).read_bytes();ck(len(data)==size and H(data)==sha,path+': public source hash mismatch');out[path,role]=data
 return out
def build(w,sha,out,meta,data,mode,ssr_input=None,ssr_hashes=None,ssr_output=None):
 raw,m,d=verify(w,sha); changes={}; result=[]
 allowed={'startup':STARTUP,'urgent':URGENT,'combined':FULL}[mode]
 ck(set(meta['paths'])==allowed,'Unexpected public source changed path set')
 ssr_in_w={p for p in SSR if '/'+p in d};ck(not ssr_in_w or ssr_in_w==SSR,'Only one SSR template manifested; stop')
 ssr_separate=mode=='combined' and not ssr_in_w
 ssr_changes={}
 if ssr_separate:
  ck(ssr_input is not None and ssr_input.is_dir() and not ssr_input.is_symlink() and set(ssr_hashes or {})==SSR,'Combined stage requires separate exact SSR input/hash arguments')
  for path in sorted(SSR):
   r=meta['paths'][path];src=data[path,'old'];new=data[path,'new'];old=file(ssr_input,path).read_bytes()
   ck(H(old)==ssr_hashes[path],path+': active SSR input hash mismatch')
   ck(H(src)==r['old_sha256'] and H(new)==r['new_sha256'],path+': SSR public source hash mismatch')
   candidate=exact_ops(old,derive(path,src,new,mode),path);protected(path,old,candidate);ck(candidate!=old,path+': no SSR delta')
   ssr_changes[path]=candidate
  if out:ck(ssr_output is not None,'Combined output requires separate new SSR output directory')
 elif ssr_input is not None or ssr_output is not None or ssr_hashes:
  raise ValueError('SSR arguments are only accepted when combined templates are absent from W')

 ck('/'+HOME not in d and not (w/'served'/HOME).exists() and not (w/'served'/HOME).is_symlink(),'Home bundle already exists; restage from correct baseline')
 for path,r in sorted(meta['paths'].items()):
  if ssr_separate and path in SSR:continue
  new=data[path,'new'];ck(H(new)==r['new_sha256'] and len(new)==r['new_bytes'],path+': invalid source candidate')
  if path==HOME:
   changes[path]=new;result.append({'path':'/'+path,'old_sha256':None,'new_sha256':H(new),'bytes':len(new),'mode':'new-exact-source'});continue
  ck('/'+path in d,'Missing manifest asset: '+path);old=file(w/'served',path).read_bytes()
  src=data[path,'old'];ck(H(src)==r['old_sha256'] and len(src)==r['old_bytes'],path+': invalid source base')
  exact=H(old)==r['old_sha256']
  if path in PAGES|{'index.html','pelak-sw.js','pelak-market-public.mjs','pelak-public-ads.mjs'}:
   ops=derive(path,src,new,mode);candidate=exact_ops(old,ops,path)
   if exact:ck(candidate==new,path+': exact-source reconstruction failure')
  else:
   ck(exact,path+': non-anchored source baseline differs');candidate=new
  ck(old!=candidate,path+': no change');protected(path,old,candidate)
  changes[path]=candidate;result.append({'path':'/'+path,'old_sha256':H(old),'new_sha256':H(candidate),'bytes':len(candidate),'mode':'exact-source' if exact else 'source-anchors'})
 # New asset inherits MIME/other static policy from the existing JS sibling.
 nm=copy.deepcopy(m);nd={e['path']:e for e in nm}
 for path,b in changes.items():
  if path==HOME:continue
  nd['/'+path].update(sha256=H(b),bytes=len(b))
 clone=copy.deepcopy(d['/'+LIVE]);clone.update(path='/'+HOME,sha256=H(changes[HOME]),bytes=len(changes[HOME]));nm.append(clone)
 for k,v in d.items():
  if k[1:] not in changes:ck(v==nd[k],k+': unrelated metadata changed')
 ck(len(nm)==len(m)+1,'Unexpected manifest count')
 nr=json.dumps(nm,ensure_ascii=False,separators=(',',':')).encode()
 # Category references are pinned: all eight standalone pages stay valid; home uses slim plus fallback.
 index=changes['index.html'];v={'startup':b'78','urgent':b'81','combined':b'80'}[mode]
 for name in (b'pelak-category-home.js?v=',b'pelak-category-live.js?v='):
  ck(index.count(name+v)==1,'Unexpected home reference')
 ck(b'id="pelak-early-startup-intro"' not in index and b'id="pelak-pwa-startup-cover"' not in index,'Startup overlay still exists')
 if mode in ('urgent','combined'):
  for p in PAGES:ck(changes[p].count(b'pelak-category-live.js?v='+v)==1,p+': unexpected category marker')
 if ssr_output:
  ck(not ssr_output.exists() and not ssr_output.is_symlink() and ssr_output.parent.is_dir() and ssr_output.resolve()!=ssr_input.resolve() and ssr_input.resolve() not in ssr_output.resolve().parents,'Invalid SSR output');ck(out is not None and out.resolve()!=ssr_output.resolve() and out.resolve() not in ssr_output.resolve().parents and ssr_output.resolve() not in out.resolve().parents,'Output overlap')
 if out:
  ck(not out.exists() and not out.is_symlink() and out.parent.is_dir() and out.resolve()!=w.resolve() and w.resolve() not in out.resolve().parents,'Invalid output')
  with tempfile.TemporaryDirectory(prefix='.pelak-speed-private-',dir=out.parent) as td:
   q=Path(td)/'candidate';shutil.copytree(w,q,symlinks=True)
   for p,b in changes.items():
    if p==HOME:
     with (q/'served'/HOME).open('xb') as f:f.write(b)
    else:file(q/'served',p).write_bytes(b)
   file(q,'manifest.json').write_bytes(nr);verify(q,H(nr));ck(not out.exists(),'Output exists');os.rename(q,out)
 if ssr_output:
  with tempfile.TemporaryDirectory(prefix='.pelak-ssr-private-',dir=ssr_output.parent) as td:
   q=Path(td)/'candidate';q.mkdir()
   for path,b in ssr_changes.items():(q/path).write_bytes(b)
   ck(not ssr_output.exists(),'SSR output exists');os.rename(q,ssr_output)
 return {'status':'PRIVATE_STAGE_ONLY' if out else 'DRY_RUN_ONLY','mode':mode,'ssr_changes':{p:{'old_sha256':ssr_hashes[p],'new_sha256':H(b),'bytes':len(b)} for p,b in ssr_changes.items()},'old_manifest_sha256':H(raw),'new_manifest_sha256':H(nr),'assets':len(nm),'changed_count':len(changes),'changes':result}
def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--input',type=Path,required=True);p.add_argument('--manifest-sha256',required=True);p.add_argument('--output',type=Path);p.add_argument('--mode',choices=['startup','urgent','combined'],required=True);p.add_argument('--approved-merged-commit',required=True);p.add_argument('--confirm-merged',choices=['YES'],required=True);p.add_argument('--source-metadata-sha256',required=True);p.add_argument('--ssr-input',type=Path);p.add_argument('--ssr-output',type=Path);p.add_argument('--ssr-ads-sha256');p.add_argument('--ssr-market-sha256');a=p.parse_args()
 ssr_hashes={k:v for k,v in [('pelak-public-ads.mjs',a.ssr_ads_sha256),('pelak-market-public.mjs',a.ssr_market_sha256)] if v is not None};ck(all(HEX.fullmatch(v) for v in ssr_hashes.values()),'Exact SSR hashes required')
 ck(HEX.fullmatch(a.manifest_sha256) and HEX.fullmatch(a.source_metadata_sha256) and GIT.fullmatch(a.approved_merged_commit),'Full exact hashes required')
 raw=file(ROOT,a.mode+'-source.json').read_bytes();ck(H(raw)==a.source_metadata_sha256,'Source metadata digest mismatch')
 meta=json.loads(raw);ck(meta['base']==BASE and meta['mode']==a.mode and GIT.fullmatch(meta['reviewed']),'Invalid public metadata')
 verify(a.input,a.manifest_sha256);os.umask(0o077)
 with tempfile.TemporaryDirectory(prefix='.pelak-speed-public-') as td:
  tmp=Path(td);ancestry(meta['reviewed'],a.approved_merged_commit,tmp);ancestry(a.approved_merged_commit,'main',tmp)
  data=assets(meta,a.approved_merged_commit,tmp);print(json.dumps(build(a.input,a.manifest_sha256,a.output,meta,data,a.mode,a.ssr_input,ssr_hashes,a.ssr_output),ensure_ascii=False,indent=2))
if __name__=='__main__':
 try:main()
 except (ValueError,OSError) as e:raise SystemExit(str(e))

