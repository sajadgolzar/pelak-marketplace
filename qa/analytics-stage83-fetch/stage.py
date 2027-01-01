#!/usr/bin/env python3
"""Private W staging only; no live activation or configuration/DB changes."""
import argparse, copy, hashlib, json, os, shutil,tempfile, subprocess, urllib.parse
from pathlib import Path,PurePosixPath
H=lambda b:hashlib.sha256(b).hexdigest()
PAGES={f'{x}/index.html' for x in ['all','businesses','motorcycles','newspaper','parts','property','services','wanted-cars']}
ASSETS={'pelak-analytics.js','pelak-category-live.js','pelak-category-home.js'}
PATHS=PAGES|ASSETS|{'index.html'}
SOURCE=Path(__file__).resolve().parent
HEAD='af1bfcbafd35e13c7c208cc9fbe2318a668ca092'
BASE='ee8e1bf3d602bd2c54c1ad1af0dec00a15790e3a'
TREE='333cc16a6cfb35b7e3781cc63dc5d4efbd344b18'
REPO='sajadgolzar/pelak-marketplace'
def fetch(url,dest,maxbytes=3000000):
 cmd=['curl','-q','--fail','--silent','--show-error','--connect-timeout','10','--max-time','40','--retry','2','--retry-delay','1','--retry-max-time','85','--proto','=https','--tlsv1.2','--compressed','--header','User-Agent: PELAK-public-source-stage','--max-filesize',str(maxbytes),'--output',str(dest),'--write-out','%{http_code}',url]
 r=subprocess.run(cmd,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
 ck(r.returncode==0 and r.stdout.strip()=='200','Public source unavailable; stop')
def ancestry(base,head,tmp):
 dest=tmp/'compare.json'
 fetch(f'https://api.github.com/repos/{REPO}/compare/{base}...{head}?per_page=1',dest,4000000)
 j=json.loads(dest.read_bytes())
 ck(j.get('status') in ('ahead','identical') and j.get('behind_by')==0 and j.get('base_commit',{}).get('sha')==base and j.get('merge_base_commit',{}).get('sha')==base,'Candidate ancestry mismatch')
def verified_sources(meta,merged,tmp):
 ancestry(HEAD,merged,tmp);ancestry(merged,'main',tmp)
 dest=tmp/'merged.json'
 fetch(f'https://api.github.com/repos/{REPO}/git/commits/{merged}',dest,4000000)
 j=json.loads(dest.read_bytes())
 ck(j.get('sha')==merged and j.get('tree',{}).get('sha')==TREE,'Merged tree differs from reviewed exact tree; stop')
 for path,r in sorted(meta.items()):
  for label,ref in [('old',BASE),('new',HEAD)]:
   dest=tmp/label/path;dest.parent.mkdir(parents=True,exist_ok=True)
   fetch(f'https://raw.githubusercontent.com/{REPO}/{ref}/'+urllib.parse.quote(path,safe='/'),dest)
   ck(H(file(tmp/label,path).read_bytes())==r[label],'Public source hash mismatch '+path)

def ck(ok,msg):
 if not ok:raise ValueError(msg)
def file(root,path):
 q=PurePosixPath(path);ck(not q.is_absolute() and q.parts and not ({'.','..'}&set(q.parts)),'invalid path')
 p=root
 for part in q.parts:p=p/part;ck(not p.is_symlink(),'symlink rejected '+path)
 ck(p.is_file(),'missing '+path);return p
def verify(w,sha):
 ck(w.is_dir() and not w.is_symlink() and not (w/'served').is_symlink(),'invalid W')
 raw=file(w,'manifest.json').read_bytes();ck(H(raw)==sha,'manifest mismatch')
 m=json.loads(raw);ck(isinstance(m,list) and m,'bad manifest');d={}
 for e in m:
  p=e['path'];ck(p.startswith('/') and p not in d,'bad manifest path')
  b=file(w/'served',p[1:]).read_bytes();ck(H(b)==e['sha256'] and len(b)==e['bytes'],'asset mismatch '+p);d[p]=e
 return raw,m,d
def version(path,b):
 anchors=[(b'pelak-category-live.js?v=82',b'pelak-category-live.js?v=83')]
 if path=='index.html':anchors.extend([(b'pelak-category-home.js?v=82',b'pelak-category-home.js?v=83'),(b'pelak-analytics.js?v=15',b'pelak-analytics.js?v=16')])
 for old,new in anchors:
  ck(b.count(old)==1 and b.count(new)==0,path+': unexpected version anchors')
  b=b.replace(old,new,1)
 return b
def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('--input',required=True,type=Path);p.add_argument('--manifest-sha256',required=True);p.add_argument('--source-metadata-sha256',required=True)
 p.add_argument('--merged-commit',required=True);p.add_argument('--confirm-merged-tree-reviewed',required=True,choices=['YES']);p.add_argument('--output',type=Path)
 a=p.parse_args();os.umask(0o077)
 ck(len(a.merged_commit)==40 and all(c in '0123456789abcdef' for c in a.merged_commit),'exact merged commit required')
 meta_raw=file(SOURCE,'meta.json').read_bytes();ck(H(meta_raw)==a.source_metadata_sha256,'source manifest mismatch')
 meta=json.loads(meta_raw);ck(set(meta)==PATHS,'source path mismatch')
 # Read-only validation of entire local candidate before any public source fetch.
 raw,m,d=verify(a.input,a.manifest_sha256)
 with tempfile.TemporaryDirectory(prefix='pelak-source-private-') as temp:
  stage(a,meta,Path(temp),raw,m,d)
def stage(a,meta,src,raw,m,d):
 verified_sources(meta,a.merged_commit,src)
 nm=copy.deepcopy(m);nd={e['path']:e for e in nm};changes={}
 for path,r in sorted(meta.items()):
  old=file(src/'old',path).read_bytes();new=file(src/'new',path).read_bytes()
  ck(H(old)==r['old'] and H(new)==r['new'],'source hash mismatch '+path)
  ck('/'+path in d,'missing W '+path);live=file(a.input/'served',path).read_bytes()
  if path in ASSETS:
   ck(live==old,'active asset differs, stop '+path)
   candidate=new
  else:
   ck(version(path,old)==new,'non-version HTML source delta '+path)
   candidate=version(path,live)
   # exact reversal proves every domestic bootstrap, HTML, SEO/header/credentials byte unchanged.
   rev=candidate.replace(b'pelak-category-live.js?v=83',b'pelak-category-live.js?v=82',1)
   if path=='index.html':rev=rev.replace(b'pelak-category-home.js?v=83',b'pelak-category-home.js?v=82',1).replace(b'pelak-analytics.js?v=16',b'pelak-analytics.js?v=15',1)
   ck(rev==live,'unexpected HTML delta '+path)
  changes[path]=(live,candidate);nd['/'+path].update(sha256=H(candidate),bytes=len(candidate))
 for path in d:
  if path[1:] not in changes:ck(nd[path]==d[path],'unrelated asset metadata changed')
 nr=json.dumps(nm,ensure_ascii=False,separators=(',',':')).encode()
 if a.output:
  ck(not a.output.exists() and not a.output.is_symlink() and a.output.parent.is_dir() and a.input.resolve() not in a.output.resolve().parents and a.output.resolve()!=a.input.resolve(),'unsafe output')
  with tempfile.TemporaryDirectory(prefix='.pelak-analytics-private-',dir=a.output.parent) as tmp:
   q=Path(tmp)/'candidate';shutil.copytree(a.input,q,symlinks=True)
   for path,(_,candidate) in changes.items():file(q/'served',path).write_bytes(candidate)
   file(q,'manifest.json').write_bytes(nr);verify(q,H(nr));os.rename(q,a.output)
 print(json.dumps({'status':'PRIVATE_STAGE_ONLY' if a.output else 'DRY_RUN_ONLY','reviewed_head':HEAD,'merged_commit_verified':a.merged_commit,'merged_tree_verified':TREE,'old_manifest_sha256':H(raw),'new_manifest_sha256':H(nr),'assets':len(m),'changed_count':len(changes),'changes':[{'path':p,'old_sha256':H(old),'new_sha256':H(new),'bytes':len(new)} for p,(old,new) in changes.items()]},ensure_ascii=False,indent=2))
if __name__=='__main__':
 try:main()
 except (ValueError,OSError,KeyError) as e:raise SystemExit(str(e))
