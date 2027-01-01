"""Synthetic real filesystem/symlink/socket transaction, no actual production services or key."""
import base64,hashlib,json,os,pathlib,re,socket,subprocess,tempfile,time
base=pathlib.Path(__file__).parent
try:
 probe=socket.socket(socket.AF_UNIX);probe.close();HAS_SOCKET=True
except PermissionError:HAS_SOCKET=False
if not HAS_SOCKET:print('NOTE sandbox denies AF_UNIX; test-only copy substitutes local regular placeholders for socket existence')
def local_test_copy(p):
 s=p.read_text();uid=os.getuid()
 if uid!=0:s=s.replace('os.getuid()==0','os.getuid()=='+str(uid)).replace('st_uid==0','st_uid=='+str(uid)).replace('uid=0,gid=0',f'uid={uid},gid={os.getgid()}')
 if not HAS_SOCKET:s=s.replace('.is_socket()', '.is_file()')
 return s
hook_source=r'''#!/usr/bin/env python3
import hashlib,json,os,pathlib,sys
name=sys.argv[1];d=pathlib.Path(os.environ['TEST_ROOT']);f=d/'hook-state.json';s=json.loads(f.read_text());s['log'].append(name);f.write_text(json.dumps(s))
if s['fail']=='verify_public_api_dead' and name=='verify_public_api':
 (d/'new.sock').unlink();sys.exit(1)
if name==s['fail'] or (s['fail'] in ('verify_public_api','verify_public_api_dead') and name=='verify_old_web'):sys.exit(1)
if name=='artifacts':print(json.dumps({'web_sha':hashlib.sha256((pathlib.Path(sys.argv[2])/'content').read_bytes()).hexdigest(),'source_sha':'f'*64,'checks':['web_manifest_exact','source_manifest_exact']}))
elif name=='stage':print(json.dumps({'generation':'new','candidate_web':str(d/'new-web')}))
else:print(json.dumps({'ok':True,'checks':s['checks']}))
'''
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def key(exp):
 enc=lambda x:base64.urlsafe_b64encode(x).rstrip(b'=').decode()
 return enc(b'{"alg":"HS256"}')+'.'+enc(json.dumps({'role':'anon','iss':'synthetic','exp':exp}).encode())+'.fake'
for fail,mode in [(f,m) for m in ('link','file') for f in ('','verify_private','verify_public_api','verify_public_api_dead','verify_public')]:
 with tempfile.TemporaryDirectory() as tmp:
  d=pathlib.Path(tmp);d.chmod(0o700);state=d/'state';reg=d/'registry';state.mkdir(mode=0o700);reg.mkdir(mode=0o700)
  def write(p,s,mode=0o600):p.write_text(s);p.chmod(mode);return p
  co=write(d/'coordinator.py',local_test_copy(base/'renewal-coordinator.py'))
  ad=write(d/'adapter',local_test_copy(base/'renewal-adapter.py'),0o700)
  hk=write(d/'hook',hook_source,0o700)
  now=int(time.time());keys={'old':key(now+7200),'new':key(now+86400)}
  sk=[]
  for g in ('old','new'):
   w=d/(g+'-web');w.mkdir();write(w/'content',g)
   sock=d/(g+'.sock')
   if HAS_SOCKET:s=socket.socket(socket.AF_UNIX);s.bind(str(sock));sk.append(s)
   else:write(sock,'synthetic socket placeholder')
   k=write(d/(g+'.jwt'),keys[g]);prev=key(now-100) if g=='old' else keys['old'];pexp=now-100 if g=='old' else now+7200
   lua=f'local anon = "{keys[g]}"\nlocal previous_anon = "{prev}"\nlocal previous_expires = {pexp}\nlocal function allowed_anon(k) return k==anon or (os.time()<previous_expires and k==previous_anon) end'
   l={'filter_chains':[{'filters':[{'typed_config':{'http_filters':[{}, {}, {'typed_config':{'default_source_code':{'inline_string':lua}}}]}}]}]}
   n=write(d/(g+'-normal'),json.dumps({'static_resources':{'listeners':[l,l]}}));f=write(d/(g+'-front'),json.dumps({'static_resources':{'listeners':[{},l]}}));gt=write(d/(g+'-gate'),g)
   m={'generation':g,'api_target':str(sock),'normal_config':str(n),'front_config':str(f),'gate_launcher':str(gt),'key_backup':str(k),'previous_expires':now-100 if g=='old' else now+7200,'normal_sha':digest(n),'front_sha':digest(f),'gate_sha':digest(gt),'key_sha':digest(k)}
   write(reg/(g+'.json'),json.dumps(m))
  api=d/'api-link';api.symlink_to(d/'old.sock');web=d/'web-link'
  old_pointer=f'from pathlib import Path\nW = Path("{d}/old-web")\nOTHER = 17 # preserve this byte-for-byte\n'
  if mode=='link':web.symlink_to(d/'old-web');wc=str(web)
  else:write(web,old_pointer);wc={'mode':'python_path_assignment','file':str(web),'variable':'W'}
  def current_web(g):
   if mode=='link':return web.resolve()==d/(g+'-web')
   return web.read_text()==old_pointer.replace('/old-web','/'+g+'-web')
  K=write(d/'current-key',keys['old'])
  names=['artifacts','gateway_health','stage','verify_private','verify_public_api','verify_public','verify_old_web','verify_old_public','restart_display','commit_state','retain']
  config=write(d/'config.json',json.dumps({'api_link':str(api),'web_link':wc,'key_file':str(K),'registry_dir':str(reg),'hooks':{name:[str(hk),name] for name in names}}))
  checks=sorted(set(re.findall(r"'([a-z][a-z0-9_]{2,63})'",(base/'renewal-coordinator.py').read_text()+(base/'renewal-adapter.py').read_text())))
  fs=write(d/'hook-state.json',json.dumps({'fail':fail,'log':[],'checks':checks}))
  env={**os.environ,'PELAK_RENEWAL_ADAPTER_CONFIG':str(config),'TEST_ROOT':str(d)}
  cmd=['python3',str(co),'--adapter',str(ad),'--state-dir',str(state),'--lock',str(d/'lock')]
  r=subprocess.run(cmd+['--check-only'],env=env,capture_output=True,text=True);assert r.returncode==0 and 'DUE' in r.stdout,(r.stdout,r.stderr)
  assert api.resolve()==d/'old.sock' and current_web('old') and K.read_text()==keys['old']
  r=subprocess.run(cmd,env=env,capture_output=True,text=True);assert r.returncode==(0 if not fail else 2),(fail,r.stdout,r.stderr)
  phase=json.loads((state/'rotation-journal.json').read_text())['phase']
  g='new' if not fail else 'old';assert api.resolve()==d/(g+'.sock') and current_web(g) and K.read_text()==keys[g]
  assert d.joinpath('old.sock').exists() and (d.joinpath('new.sock').exists() or fail=='verify_public_api_dead')
  assert phase==('completed' if not fail else 'aborted' if fail=='verify_private' else 'rolled_back'),(phase,r.stdout)
  if fail=='verify_private':assert 'restart_display' not in json.loads(fs.read_text())['log']
  if fail in ('verify_public_api','verify_public_api_dead'):
   log=json.loads(fs.read_text())['log'];assert 'restart_display' not in log and 'verify_old_web' not in log and 'verify_old_public' in log
   assert json.loads((state/'rotation-journal.json').read_text())['rollback_api_first'] is True
  for s in sk:s.close()
  print('PASS real local API symlink/key and web pointer',mode,'check-only and',fail or 'success',phase)
