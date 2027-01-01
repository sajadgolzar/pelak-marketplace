#!/usr/bin/env python3
"""Root-local adapter for renewal-coordinator.py. Private config path via PELAK_RENEWAL_ADAPTER_CONFIG.
No production paths or credentials are built in. Hook commands are explicit argv, never shell.
Config/registry/transaction records are root-owned 0600, directories 0700. Hook contract documented
in renewal-adapter-contract.md. Only public anon key bytes are handled, never signer secrets."""
import ast,base64,hashlib,json,os,pathlib,re,secrets,stat,subprocess,sys,time
assert os.getuid()==0 and len(sys.argv)==3
STEP=sys.argv[1];J=pathlib.Path(sys.argv[2]);assert J.is_absolute()
def private(p,directory=False):
 p=pathlib.Path(p);assert p.is_absolute() and not p.is_symlink()
 s=p.stat();assert s.st_uid==0 and s.st_mode&0o077==0 and (p.is_dir() if directory else p.is_file())
 return p
def load(p):return json.loads(private(p).read_text())
def runtime_file(p):
 p=pathlib.Path(p);assert p.is_absolute() and not p.is_symlink() and p.is_file()
 st=p.stat();assert st.st_uid==0 and st.st_mode&0o027==0 # controlled group-read permitted, no writes/world
 return p
def digest(p):return hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
def atomic_bytes(p,b,mode=0o600,uid=0,gid=0):
 p=pathlib.Path(p);tmp=p.parent/('.renew-'+secrets.token_hex(8))
 fd=os.open(tmp,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,mode)
 try:
  os.fchown(fd,uid,gid);os.fchmod(fd,mode)
  with os.fdopen(fd,'wb') as f:f.write(b);f.flush();os.fsync(f.fileno())
  os.replace(tmp,p);syncdir(p.parent)
 finally:
  if tmp.exists():tmp.unlink()
def syncdir(p):
 fd=os.open(p,os.O_RDONLY|os.O_DIRECTORY);os.fsync(fd);os.close(fd)
def atom_json(p,x):atomic_bytes(p,(json.dumps(x,sort_keys=True,separators=(',',':'))+'\n').encode())
def pathstr(p):
 p=pathlib.Path(p);assert p.is_absolute() and '..' not in p.parts and len(str(p))<1024;return str(p)
def resolved_link(p):
 p=pathlib.Path(p);assert p.is_symlink();return str(p.resolve(strict=True))
def atomic_link(p,target,expected):
 p=pathlib.Path(p);target=pathstr(target);assert resolved_link(p)==expected and pathlib.Path(target).exists()
 tmp=p.parent/('.renew-link-'+secrets.token_hex(8));os.symlink(target,tmp)
 try:os.replace(tmp,p);syncdir(p.parent)
 finally:
  if tmp.is_symlink():tmp.unlink()
 assert resolved_link(p)==str(pathlib.Path(target).resolve(strict=True))
def anon_claims(t):
 assert re.fullmatch(r'[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+',t)
 x=t.split('.')[1];c=json.loads(base64.urlsafe_b64decode(x+'='*(-len(x)%4)));assert c.get('role')=='anon' and type(c.get('exp')) is int
 return c
def anon(path):
 b=pathlib.Path(path).read_bytes();return b,anon_claims(b.decode().strip())
def hash64(v):assert isinstance(v,str) and re.fullmatch(r'[a-f0-9]{64}',v);return v
C=load(os.environ['PELAK_RENEWAL_ADAPTER_CONFIG'])
assert set(C)=={'api_link','web_link','key_file','registry_dir','hooks'}
API=pathstr(C['api_link']);WC=C['web_link'];WEB=pathstr(WC) if isinstance(WC,str) else pathstr(WC['file']);K=pathlib.Path(pathstr(C['key_file']));REG=private(C['registry_dir'],True);STATE=private(J.parent,True)
assert K.is_file() and not K.is_symlink() and K.stat().st_uid==0
# The display pointer may be a live symlink OR one reviewed top-level Python path assignment.
# For a source pointer, preserve every byte except one simple quoted path token; prove reverse AST.
if not isinstance(WC,str):
 assert set(WC)=={'mode','file','variable'} and WC['mode']=='python_path_assignment'
 assert re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]{0,63}',WC['variable'])
 runtime_file(WEB)
def pointer_source(raw):
 tree=ast.parse(raw)
 hits=[x for x in tree.body if isinstance(x,ast.Assign) and len(x.targets)==1 and isinstance(x.targets[0],ast.Name) and x.targets[0].id==WC['variable']]
 assert len(hits)==1
 n=hits[0].value
 if isinstance(n,ast.Call):
  assert isinstance(n.func,ast.Name) and n.func.id=='Path' and len(n.args)==1 and not n.keywords
  n=n.args[0]
 assert isinstance(n,ast.Constant) and isinstance(n.value,str) and n.lineno==n.end_lineno
 lines=raw.splitlines(keepends=True);start=sum(len(x) for x in lines[:n.lineno-1])+n.col_offset;end=sum(len(x) for x in lines[:n.lineno-1])+n.end_col_offset
 token=raw[start:end];assert token[:1] in (b"'",b'"') and token[-1:]==token[:1] and token[1:-1]==n.value.encode()
 assert re.fullmatch(r'/[A-Za-z0-9_./-]+',n.value) and '..' not in pathlib.PurePosixPath(n.value).parts
 return tree,n.value,start,end,token[:1]
def web_resolve():
 if isinstance(WC,str):return resolved_link(WEB)
 _,v,_,_,_=pointer_source(runtime_file(WEB).read_bytes());return str(pathlib.Path(v).resolve(strict=True))
def web_pointer_sha():
 return None if isinstance(WC,str) else digest(runtime_file(WEB))
def web_replacement(raw,target,expected):
 tree,v,start,end,q=pointer_source(raw);assert str(pathlib.Path(v).resolve(strict=True))==expected
 assert re.fullmatch(r'/[A-Za-z0-9_./-]+',target) and '..' not in pathlib.PurePosixPath(target).parts and pathlib.Path(target).is_dir()
 out=raw[:start]+q+target.encode()+q+raw[end:]
 after,nv,st,en,_=pointer_source(out);assert nv==target and out[:st]==raw[:start] and out[en:]==raw[end:]
 class Reverse(ast.NodeTransformer):
  def visit_Constant(self,n):
   if n.value==target and n.lineno==tree.body[[i for i,x in enumerate(tree.body) if isinstance(x,ast.Assign) and len(x.targets)==1 and isinstance(x.targets[0],ast.Name) and x.targets[0].id==WC['variable']][0]].lineno:return ast.copy_location(ast.Constant(v),n)
   return n
 assert ast.dump(Reverse().visit(after),include_attributes=False)==ast.dump(tree,include_attributes=False)
 return out
def predicted_web_sha(target,expected):
 return None if isinstance(WC,str) else hashlib.sha256(web_replacement(runtime_file(WEB).read_bytes(),target,expected)).hexdigest()
def web_switch(target,expected,expected_sha,new_sha):
 if isinstance(WC,str):atomic_link(WEB,target,expected);return
 assert web_pointer_sha()==expected_sha
 p=runtime_file(WEB);out=web_replacement(p.read_bytes(),target,expected)
 assert hashlib.sha256(out).hexdigest()==new_sha
 st=p.stat();atomic_bytes(p,out,stat.S_IMODE(st.st_mode),st.st_uid,st.st_gid)
 assert web_resolve()==target and web_pointer_sha()==new_sha
HOOKS=C['hooks'];required={'artifacts','gateway_health','stage','verify_private','verify_public_api','verify_public','verify_old_web','verify_old_public','restart_display','commit_state','retain'}
assert set(HOOKS)==required
def hook(name,*args,checks=None):
 argv=HOOKS[name];assert isinstance(argv,list) and argv and all(isinstance(v,str) and '\x00' not in v for v in argv)
 exe=pathlib.Path(argv[0]);assert exe.is_absolute() and exe.is_file() and exe.stat().st_uid==0 and exe.stat().st_mode&0o022==0
 r=subprocess.run([*argv,*map(str,args)],stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=900,check=False)
 assert r.returncode==0 and len(r.stdout)<=32768
 x=json.loads(r.stdout)
 if checks is not None:
  assert set(x)=={'ok','checks'} and x['ok'] is True and set(checks)<=set(x['checks'])
 return x
def checked_result(x):
 assert isinstance(x,dict) and set(x)=={'ok','checks'} and x['ok'] is True and isinstance(x['checks'],list)
 assert all(isinstance(k,str) and re.fullmatch(r'[a-z0-9_]{1,64}',k) for k in x['checks'])
 return x
def result(checks):
 print(json.dumps(checked_result({'ok':True,'checks':sorted(set(checks))})))
def manifest(g):
 assert re.fullmatch(r'[A-Za-z0-9_.-]{1,80}',g)
 m=load(REG/(g+'.json'));assert set(m)=={'generation','api_target','normal_config','front_config','gate_launcher','key_backup','previous_expires','normal_sha','front_sha','gate_sha','key_sha'}
 assert m['generation']==g and type(m['previous_expires']) is int
 for f,h in [('normal_config','normal_sha'),('front_config','front_sha'),('gate_launcher','gate_sha'),('key_backup','key_sha')]:
  p=private(m[f]) if f=='key_backup' else runtime_file(m[f]);assert digest(p)==hash64(m[h])
 assert pathlib.Path(m['api_target']).is_socket()
 # Verify the active three anchors and overlap expiry against the registry key,
 # rather than accepting yesterday's generation metadata as authority.
 key,c=anon(m['key_backup']);key=key.decode().strip()
 previous=set()
 for field,indexes in [('normal_config',(0,1)),('front_config',(1,))]:
  cfg=json.loads(pathlib.Path(m[field]).read_text())
  for ix in indexes:
   lua=cfg['static_resources']['listeners'][ix]['filter_chains'][0]['filters'][0]['typed_config']['http_filters'][2]['typed_config']['default_source_code']['inline_string']
   l=lua.splitlines();assert len(l)>=4 and l[0]=='local anon = "'+key+'"'
   pm=re.fullmatch(r'local previous_anon = "([A-Za-z0-9_.-]+)"',l[1]);em=re.fullmatch(r'local previous_expires = ([0-9]+)',l[2]);assert pm and em
   pc=anon_claims(pm.group(1));assert pc['exp']==int(em.group(1))==m['previous_expires'] and pm.group(1)!=key and pc['exp']<c['exp']
   assert all(pc.get(k)==c.get(k) for k in ('iss','aud','role')) and re.search(r'os\.time\(\)\s*<\s*previous_expires','\n'.join(l[3:]))
   previous.add(hashlib.sha256(pm.group(1).encode()).hexdigest())
 assert len(previous)==1
 return m
def live_manifest(api):
 found=[]
 for p in REG.glob('*.json'):
  m=load(p)
  if str(pathlib.Path(m.get('api_target','/nonexistent')).resolve())==api:found.append(m.get('generation'))
 assert len(found)==1,'actual API target must identify exactly one known generation'
 return manifest(found[0])
def artifacts(w):
 q=hook('artifacts',w)
 assert set(q)=={'web_sha','source_sha','checks'} and {'web_manifest_exact','source_manifest_exact'}<=set(q['checks'])
 return hash64(q['web_sha']),hash64(q['source_sha'])
def snapshot(m,w,key):
 b,c=anon(key);assert hashlib.sha256(b).hexdigest()==m['key_sha']
 ws,ss=artifacts(w)
 hook('gateway_health',m['generation'],m['api_target'],checks={'config_hashes_loaded','gate_healthy','normal_healthy','front_healthy'})
 return {'generation':m['generation'],'expires':c['exp'],'previous_expires':m['previous_expires'],'healthy':True,'key_sha':m['key_sha'],'web_sha':ws,'source_sha':ss,'normal_sha':m['normal_sha'],'front_sha':m['front_sha'],'gate_sha':m['gate_sha']}
def capture():
 api=resolved_link(API);w=web_resolve();m=live_manifest(api);return snapshot(m,w,K)
def journal():
 j=load(J);assert j['v']==1 and re.fullmatch(r'[a-f0-9]{20}',j['run']);return j
def txn(j):return STATE/('adapter-'+j['run']+'.json')
def gettx(j):
 t=load(txn(j));assert t['run']==j['run'] and t['old_snapshot']==j['old'];return t
def check_phase(j,*ph):assert j['phase'] in ph
def copy_key(src,expected_sha):
 p=private(src);b,c=anon(p);assert hashlib.sha256(b).hexdigest()==expected_sha
 s=K.stat();assert stat.S_ISREG(s.st_mode) and s.st_uid==0 and not K.is_symlink()
 atomic_bytes(K,b,stat.S_IMODE(s.st_mode),s.st_uid,s.st_gid);assert digest(K)==expected_sha
def old_key(t):return manifest(t['old_snapshot']['generation'])['key_backup']
def new_key(j):return manifest(j['candidate']['generation'])['key_backup']
def restore_link(p,old,allowed):
 # A failed candidate may have lost its socket. In rollback ONLY, accept a
 # dangling symlink when its exact absolute target is the recorded candidate.
 p=pathlib.Path(p);assert p.is_symlink();raw=os.readlink(p);assert pathlib.Path(raw).is_absolute()
 cur=str(pathlib.Path(raw).resolve(strict=False));assert cur in allowed
 if cur==old:return
 assert pathlib.Path(old).is_socket() and os.readlink(p)==raw
 tmp=p.parent/('.restore-link-'+secrets.token_hex(8));os.symlink(old,tmp)
 try:
  assert os.readlink(p)==raw;os.replace(tmp,p);syncdir(p.parent)
 finally:
  if tmp.is_symlink():tmp.unlink()
 assert resolved_link(p)==str(pathlib.Path(old).resolve(strict=True))
def snap_matches(j):
 t=gettx(j);m=manifest(j['candidate']['generation']);assert snapshot(m,t['candidate_web'],new_key(j))==j['candidate'];return t,m
def main():
 if STEP=='capture':print(json.dumps(capture()));return
 j=journal()
 if STEP=='stage':
  check_phase(j,'captured');assert capture()==j['old']
  oldm=live_manifest(resolved_link(API));t={'run':j['run'],'old_snapshot':j['old'],'old_api':resolved_link(API),'old_web':web_resolve(),'old_web_pointer_sha':web_pointer_sha(),'candidate_web_pointer_sha':None,'old_key_sha':digest(K),'candidate_web':None,'candidate_api':None}
  assert not txn(j).exists();atom_json(txn(j),t)
  # This hook uses local signer, immutable stage/gate helper and fresh private containers only.
  q=hook('stage',str(J),str(txn(j)));assert set(q)=={'generation','candidate_web'}
  m=manifest(q['generation']);w=pathstr(q['candidate_web']);assert pathlib.Path(w).is_dir()
  assert m['generation']!=oldm['generation'] and m['api_target']!=oldm['api_target'] and w!=t['old_web']
  for k in ('normal_config','front_config','gate_launcher','key_backup'):assert m[k]!=oldm[k]
  t['candidate_web']=str(pathlib.Path(w).resolve());assert web_pointer_sha()==t['old_web_pointer_sha'];t['candidate_web_pointer_sha']=predicted_web_sha(t['candidate_web'],t['old_web']);t['candidate_api']=str(pathlib.Path(m['api_target']).resolve());atom_json(txn(j),t)
  cand=snapshot(m,t['candidate_web'],m['key_backup']);assert cand['source_sha']==j['old']['source_sha'] and cand['previous_expires']==j['old']['expires']
  assert capture()==j['old'];print(json.dumps(cand));return
 t=gettx(j);old=t['old_snapshot'];cand=j['candidate']
 if STEP=='verify_private':
  check_phase(j,'staged_only');snap_matches(j);q=checked_result(hook(STEP,str(J),str(txn(j))));print(json.dumps(q));return
 if STEP=='switch_api':
  check_phase(j,'switch_api');snap_matches(j);assert capture()==old
  atomic_link(API,t['candidate_api'],t['old_api']);hook('gateway_health',old['generation'],t['old_api'],checks={'config_hashes_loaded','gate_healthy','normal_healthy','front_healthy'});hook('verify_public_api',str(J),str(txn(j)),checks={'both_keys_public','old_stack_retained'});result({'new_api_link','old_stack_retained','both_keys_public'});return
 if STEP=='switch_web_key':
  check_phase(j,'switch_web_key');assert resolved_link(API)==t['candidate_api'] and digest(K)==old['key_sha']
  assert artifacts(t['candidate_web'])==(cand['web_sha'],cand['source_sha'])
  web_switch(t['candidate_web'],t['old_web'],t['old_web_pointer_sha'],t['candidate_web_pointer_sha']);copy_key(new_key(j),cand['key_sha']);result({'new_web_link','new_key_file','source_unchanged'});return
 if STEP=='restart_display':
  check_phase(j,'restart_display','rollback_web_key');hook(STEP,str(J),str(txn(j)),checks={'display_only'});result({'display_only'});return
 if STEP=='restore_web_key':
  check_phase(j,'rollback_web_key');cur=web_resolve();assert cur in {t['old_web'],t['candidate_web']}
  if cur==t['candidate_web']:web_switch(t['old_web'],cur,t['candidate_web_pointer_sha'],t['old_web_pointer_sha'])
  else:assert web_pointer_sha()==t['old_web_pointer_sha']
  assert digest(K) in {old['key_sha'],cand['key_sha']}
  if digest(K)!=old['key_sha']:copy_key(old_key(t),old['key_sha'])
  result({'old_web_link','old_key_file'});return
 if STEP=='restore_api':
  check_phase(j,'rollback_api');assert web_resolve()==t['old_web'] and web_pointer_sha()==t['old_web_pointer_sha'] and digest(K)==old['key_sha']
  restore_link(API,t['old_api'],{t['old_api'],t['candidate_api']});result({'old_api_link'});return
 if STEP in ('verify_old_web','verify_old_public','verify_public','commit_state','retain'):
  allowed={'verify_old_web':('rollback_web_key',),'verify_old_public':('rollback_api',),'verify_public':('verify_public',),'commit_state':('commit_state',),'retain':('commit_state','rolled_back')}
  check_phase(j,*allowed[STEP])
  if STEP=='verify_old_web':assert web_resolve()==t['old_web'] and web_pointer_sha()==t['old_web_pointer_sha'] and digest(K)==old['key_sha']
  if STEP=='verify_old_public':assert capture()==old
  if STEP in ('verify_public','commit_state'):assert capture()==cand
  q=checked_result(hook(STEP,str(J),str(txn(j))));print(json.dumps(q));return
 raise ValueError('unknown step')
try:main()
except Exception:
 # No raw exception or hook output can leak paths/keys or private configuration.
 print(json.dumps({'ok':False,'checks':[]}));sys.exit(2)
