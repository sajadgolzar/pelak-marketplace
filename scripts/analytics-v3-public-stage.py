#!/usr/bin/env python3
"""Source-only analytics staging helper. No activation or database access."""
import argparse,base64,bz2,collections,difflib,hashlib,json,os,re,shutil,tempfile,zlib,subprocess,urllib.parse
from pathlib import Path,PurePosixPath
H=lambda b:hashlib.sha256(b).hexdigest()
EXPECTED_PATHS={'index.html','all/index.html','businesses/index.html','motorcycles/index.html','newspaper/index.html','parts/index.html','property/index.html','services/index.html','wanted-cars/index.html','pelak-analytics.js','pelak-approved-ui.js','pelak-category-live.js','pelak-showroom-inventory.js','pelak-showroom-profile.js','pelak-showroom-profile.mjs','showrooms/directory.js'}
SOURCE_BASE='328529dc67ff826ec6bcb5a90a50cd246dfe5099'
SOURCE_CANDIDATE='f17962b59d998f8af6d9339b7c5135a0d23577ca'
HEX=re.compile(r'^[0-9a-f]{64}$')
URLS=re.compile(rb'https?://[^\s"\'`<>\\)\]]+')
# Never print matched credentials or URLs: compare opaque bytes in memory.
TOKENS=re.compile(rb'(?:sb_publishable_[A-Za-z0-9_-]+|sb_secret_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)')
SEO=(re.compile(rb'<meta[^>]*(?:description|og:|twitter:)[^>]*>',re.I),re.compile(rb'<title>.*?</title>',re.S|re.I),re.compile(rb'<link[^>]*canonical[^>]*>',re.I),re.compile(rb'<script[^>]*application/ld\+json[^>]*>.*?</script>',re.S|re.I))

def check(ok,message):
 if not ok: raise SystemExit(message)

def exact_file(root,path):
 pos=PurePosixPath(path)
 check(not pos.is_absolute() and bool(pos.parts) and '..' not in pos.parts and '.' not in pos.parts,'Invalid manifest path')
 p=root
 for part in pos.parts:
  p=p/part;check(not p.is_symlink(),f'Symlink rejected: {path}')
 check(p.is_file(),f'Missing file: {path}');return p

def verified_manifest(w,manifest_sha=None):
 check(w.is_dir() and not w.is_symlink(),'Invalid web-candidate root')
 served=w/'served'; check(served.is_dir() and not served.is_symlink(),'Invalid served root')
 mf=w/'manifest.json';check(mf.is_file() and not mf.is_symlink(),'Missing manifest')
 raw=mf.read_bytes()
 if manifest_sha is not None:check(H(raw)==manifest_sha,'Active manifest SHA does not match approved exact snapshot; stop')
 m=json.loads(raw);check(isinstance(m,list) and len(m)>0,'Unsupported manifest shape')
 paths={}
 for e in m:
  path=e.get('path');check(isinstance(path,str) and path.startswith('/') and path not in paths,'Duplicate/invalid manifest path')
  p=exact_file(served,path.lstrip('/'));a=p.read_bytes()
  check(H(a)==e.get('sha256') and len(a)==e.get('bytes'),f'Manifest mismatch: {path}')
  paths[path]=e
 return raw,m,paths

def protected(path,before,after):
 for rex,label in ((URLS,'external URLs'),(TOKENS,'public/runtime keys')):
  check(collections.Counter(rex.findall(before))==collections.Counter(rex.findall(after)),f'{path}: {label} changed; stop')
 if path.endswith('.html'):
  for rex in SEO+(re.compile(rb'<header\b[^>]*>.*?</header>',re.I|re.S),):check(rex.findall(before)==rex.findall(after),f'{path}: protected HTML content changed; stop')

def exact_source(path,root,sha,size):
 check(root is not None,'Source-based package requires both verified source directories')
 b=exact_file(root,path).read_bytes();check(H(b)==sha and len(b)==size,f'{path}: exact source bytes do not match declared source SHA');return b

def derive_anchors(path,a,b):
 # Reconstruct the exact tested edit list from pinned public source bytes, not live content.
 if path.endswith('/index.html'):
  x=b'pelak-category-live.js?v=77' if a.count(b'pelak-category-live.js?v=77')==1 else b'pelak-category-live.js?v=76';y=b'pelak-category-live.js?v=78';check(a.count(x)==1 and a.replace(x,y)==b,f'{path}: unexpected category source change');return [(x,y)]
 aa=a.splitlines(keepends=True);bb=b.splitlines(keepends=True);edits=[]
 for tag,i,j,x,y in difflib.SequenceMatcher(None,aa,bb,autojunk=False).get_opcodes():
  if tag=='equal':continue
  before=b''.join(aa[i:j]);after=b''.join(bb[x:y]);l=r=0
  while not before or a.count(before)!=1:
   if i-l>0:l+=1;before=aa[i-l]+before;after=aa[i-l]+after
   if before and a.count(before)==1:break
   if j+r<len(aa):before+=aa[j+r];after+=aa[j+r];r+=1
   check(not(i-l==0 and j+r==len(aa) and a.count(before)!=1),f'{path}: unanchored source edit')
  check(collections.Counter(URLS.findall(before))==collections.Counter(URLS.findall(after)),f'{path}: source edit modifies external URL')
  edits.append((before,after))
 cur=a
 for before,after in edits:
  check(cur.count(before)==1,f'{path}: not unique source anchor');cur=cur.replace(before,after,1)
 check(cur==b,f'{path}: source edit sequence is not exact');return edits

def apply_one(path,a,r,source_dir,old_source_dir):
 old_match=H(a)==r['old_sha256'] and len(a)==r['old_bytes'];mode=r['mode']
 if mode=='exact_source':
  # Generated minified bundles are never overwritten if host bytes differ from exact tested source.
  check(old_match,f'{path}: generated bundle differs from source baseline; inspect domestic adaptation, stop')
  check(source_dir is not None,'Requires verified candidate source bytes')
  b=exact_source(path,source_dir,r['new_sha256'],r['new_bytes'])
 else:
  check(mode=='source_anchors',f'{path}: unknown edit mode');b=a
  src_old=exact_source(path,old_source_dir,r['old_sha256'],r['old_bytes']);src_new=exact_source(path,source_dir,r['new_sha256'],r['new_bytes']);ops=derive_anchors(path,src_old,src_new)
  for i,(before,after) in enumerate(ops,1):
   check(bool(before),f'{path}: empty anchor')
   check(b.count(before)==1,f'{path}: exact anchor {i} has {b.count(before)} matches; stop (no fuzzy edits)')
   b=b.replace(before,after,1)
 if old_match:check(H(b)==r['new_sha256'] and len(b)==r['new_bytes'],f'{path}: source reconstruction differs')
 check(a!=b,f'{path}: no effective edit');protected(path,a,b)
 return b,old_match

# Only immutable public repository metadata. Every deployment-specific path and
# expected manifest/index/category hash is a required operator-supplied argument.
REPO='sajadgolzar/pelak-marketplace'
REVIEWED='de91639c1c1f1f04972c190ae69b9f3b571a84df'
SOURCE_MANIFEST='32ce26933e800b3f381381de5e7163d9976d3a765bc3d602c38d2cb474d1778f'
CONTENT_MANIFEST='db7142f9d1ce20927e471ac7dfa9d9e6f9b7a2f3d0f759adb67747929ddbac66'
HERE=Path(__file__).resolve().parent
def load_pinned(name,sha):
 b=(HERE/name).read_bytes();check(H(b)==sha,f'{name}: public metadata hash mismatch');return json.loads(b)
def curl_public(url,target,max_bytes):
 # No auth, redirects, retry, ~/.curlrc, arbitrary host, or private values.
 cmd=['curl','-q','--fail','--silent','--show-error','--connect-timeout','5','--max-time','15','--proto','=https','--tlsv1.2','--compressed','--header','User-Agent: PELAK-public-source-stage','--max-filesize',str(max_bytes),'--output',str(target),'--write-out','%{http_code}',url]
 r=subprocess.run(cmd,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
 check(r.returncode==0 and r.stdout.strip()=='200','public source unavailable; no stage')
def ancestry(base,head,tmp):
 check(re.fullmatch(r'[0-9a-f]{40}',base) and (head=='main' or re.fullmatch(r'[0-9a-f]{40}',head)),'bad commit argument')
 target=tmp/'compare.json';curl_public(f'https://api.github.com/repos/{REPO}/compare/{base}...{head}?per_page=1',target,4_000_000)
 j=json.loads(target.read_bytes());check(j.get('status') in ('ahead','identical') and j.get('behind_by')==0 and j.get('base_commit',{}).get('sha')==base and j.get('merge_base_commit',{}).get('sha')==base,'candidate is not verified merged public source')
def fetch_assets(m,commit,dest):
 for name,ref,sha_key,bytes_key in [('base',m['source_base'],'old_sha256','old_bytes'),('candidate',commit,'new_sha256','new_bytes')]:
  for path,r in sorted(m['paths'].items()):
   pos=PurePosixPath(path);check(not pos.is_absolute() and '..' not in pos.parts and '.' not in pos.parts,'invalid public asset path')
   target=dest/name/path;target.parent.mkdir(parents=True,exist_ok=True)
   url=f'https://raw.githubusercontent.com/{REPO}/{ref}/'+urllib.parse.quote(path,safe='/')
   curl_public(url,target,r[bytes_key]+1024*1024)
   b=target.read_bytes();check(len(b)==r[bytes_key] and H(b)==r[sha_key],f'{name}/{path}: exact public source SHA mismatch')
def step(before,after,expected,added):
 expected,added=set(expected),set(added)
 check(not set(before)-set(after),'unexpected deleted manifest path')
 check(set(after)-set(before)==added,'unexpected added manifest path')
 changed={p for p in set(before)|set(after) if before.get(p)!=after.get(p)}
 check(changed==expected,'reviewed content-only changed path set mismatch')
 check(not changed.intersection('/'+p for p in EXPECTED_PATHS),'unexpected analytics asset overlap')
def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('--approved-merged-commit',required=True)
 p.add_argument('--confirm-merged',choices=['YES'],required=True)
 for name in ('base','price','news'):
  p.add_argument('--'+name+'-w',required=True,type=Path);p.add_argument('--'+name+'-manifest-sha256',required=True)
 p.add_argument('--expected-index-sha256',required=True);p.add_argument('--expected-category-sha256',required=True)
 p.add_argument('--output',type=Path);a=p.parse_args()
 for s in (a.base_manifest_sha256,a.price_manifest_sha256,a.news_manifest_sha256,a.expected_index_sha256,a.expected_category_sha256):check(HEX.fullmatch(s),'must supply independently verified exact 64-hex SHA')
 check(re.fullmatch(r'[0-9a-f]{40}',a.approved_merged_commit),'approved merged commit must be full immutable SHA')
 m=load_pinned('analytics-v3-source-assets.json',SOURCE_MANIFEST);allow=load_pinned('analytics-v3-content-paths.json',CONTENT_MANIFEST)
 check(m['source_base']==SOURCE_BASE and m['source_candidate_commit']==REVIEWED and set(m['paths'])==EXPECTED_PATHS,'unexpected public source manifest')
 raws=[];maps=[]
 for root,sha in [(a.base_w,a.base_manifest_sha256),(a.price_w,a.price_manifest_sha256),(a.news_w,a.news_manifest_sha256)]:
  raw,arr,paths=verified_manifest(root,sha)
  check(paths['/index.html']['sha256']==a.expected_index_sha256 and paths['/pelak-category-live.js']['sha256']==a.expected_category_sha256,'index/category baseline changed')
  raws.append((raw,arr));maps.append(paths)
 step(maps[0],maps[1],allow['price_paths'],allow['price_added']);step(maps[1],maps[2],allow['news_paths'],allow['news_added']);step(maps[0],maps[2],allow['union_paths'],allow['price_added']+allow['news_added'])
 if a.output:
  check(not a.output.exists() and not a.output.is_symlink() and a.output.parent.is_dir(),'output must be new private directory')
  check(a.output.resolve()!=a.news_w.resolve() and a.news_w.resolve() not in a.output.resolve().parents,'output overlaps active W')
 os.umask(0o077)
 with tempfile.TemporaryDirectory(prefix='.analytics-public-source-') as td:
  tmp=Path(td)
  # Both ancestor checks are mandatory, including candidate on current public main.
  ancestry(REVIEWED,a.approved_merged_commit,tmp);ancestry(a.approved_merged_commit,'main',tmp)
  fetch_assets(m,a.approved_merged_commit,tmp)
  # Recheck every W file after network fetch to catch races.
  raw,arr,paths=verified_manifest(a.news_w,a.news_manifest_sha256)
  changes={};result=[]
  for path,r in sorted(m['paths'].items()):
   before=exact_file(a.news_w/'served',path).read_bytes()
   after,exact=apply_one(path,before,r,tmp/'candidate',tmp/'base')
   changes[path]=after;item={'path':'/'+path,'old_sha256':H(before),'new_sha256':H(after),'bytes':len(after),'source_baseline_exact':exact}
   result.append(item);paths[item['path']]['sha256']=item['new_sha256'];paths[item['path']]['bytes']=item['bytes']
  new_manifest=json.dumps(arr,ensure_ascii=False,separators=(',',':')).encode()
  if a.output:
   with tempfile.TemporaryDirectory(prefix='.analytics-private-stage-',dir=a.output.parent) as t2:
    tmpw=Path(t2)/'web-candidate';shutil.copytree(a.news_w,tmpw,symlinks=True)
    for path,body in changes.items():exact_file(tmpw/'served',path).write_bytes(body)
    (tmpw/'manifest.json').write_bytes(new_manifest);verified_manifest(tmpw,H(new_manifest));check(not a.output.exists(),'output exists; stop');os.rename(tmpw,a.output)
  print(json.dumps({'status':'PRIVATE_STAGE_ONLY' if a.output else 'DRY_RUN_ONLY','source_commit':a.approved_merged_commit,'old_manifest_sha256':H(raw),'new_manifest_sha256':H(new_manifest),'changed_count':len(changes),'assets':result},ensure_ascii=False,indent=2))
if __name__=='__main__':main()
