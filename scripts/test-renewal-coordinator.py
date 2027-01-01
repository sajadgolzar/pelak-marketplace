"""Synthetic coordinator transaction test; no real service, socket, key or production data.
Nonroot test adapts ownership assertions in a temporary copy only, never actual coordinator."""
import json,os,pathlib,subprocess,tempfile,time
base=pathlib.Path(__file__).with_name('renewal-coordinator.py')
source=base.read_text();uid=os.getuid()
if uid!=0:source=source.replace('os.getuid()==0','os.getuid()=='+str(uid)).replace('st_uid==0','st_uid=='+str(uid))
checks=sorted(set(__import__('re').findall(r"'([a-z][a-z0-9_]{2,63})'",source)))
adapter_source=r'''#!/usr/bin/env python3
import json,pathlib,sys
step=sys.argv[1];j=pathlib.Path(sys.argv[2]);d=j.parent
f=d/'fake.json';s=json.loads(f.read_text());s['log'].append(step);f.write_text(json.dumps(s))
def save():f.write_text(json.dumps(s))
if s['fail']==step:sys.exit(1)
if step=='capture':
 print(json.dumps(s['new'] if s['api']=='new' and s['web']=='new' and s['key']=='new' else s['old']));sys.exit()
if step=='stage':print(json.dumps(s['new']));sys.exit()
if step=='switch_api':s['api']='new'
if step=='switch_web_key':assert s['api']=='new';s['web']=s['key']='new'
if step=='restore_web_key':s['web']=s['key']='old'
if step=='verify_old_web':assert s['web']==s['key']=='old'
if step=='restore_api':assert s['web']==s['key']=='old';s['api']='old'
if step=='verify_old_public':assert s['api']==s['web']==s['key']=='old'
if step=='verify_public':assert s['api']==s['web']==s['key']=='new'
save()
print(json.dumps({'ok':True,'checks':s['checks']}))
'''
now=int(time.time())
def snapshot(g,e,p):
 x={'generation':g,'expires':e,'previous_expires':p,'healthy':True}
 for k in ('key_sha','web_sha','source_sha','normal_sha','front_sha','gate_sha'):
  x[k]=('1' if g=='old' or k=='source_sha' else '2')*64
 return x
for fail,expected in [('',0),('verify_private',2),('verify_public',2),('switch_web_key',2)]:
 with tempfile.TemporaryDirectory() as td:
  d=pathlib.Path(td);d.chmod(0o700);c=d/'coordinator.py';c.write_text(source);ad=d/'adapter';ad.write_text(adapter_source);ad.chmod(0o700)
  fake={'old':snapshot('old',now+7200,now-100),'new':snapshot('new',now+86400,now+7200),'api':'old','web':'old','key':'old','fail':fail,'log':[],'checks':checks}
  (d/'fake.json').write_text(json.dumps(fake))
  res=subprocess.run(['python3',str(c),'--adapter',str(ad),'--state-dir',str(d),'--lock',str(d/'shared.lock')],capture_output=True,text=True)
  assert res.returncode==expected,(fail,res.stdout,res.stderr)
  s=json.loads((d/'fake.json').read_text());phase=json.loads((d/'rotation-journal.json').read_text())['phase']
  if not fail:assert phase=='completed' and s['api']==s['web']==s['key']=='new'
  elif fail=='verify_private':assert phase=='aborted' and 'switch_api' not in s['log'] and s['api']==s['web']==s['key']=='old'
  else:
   assert phase=='rolled_back' and s['api']==s['web']==s['key']=='old'
   assert s['log'].index('restore_web_key')<s['log'].index('verify_old_web')<s['log'].index('restore_api')
  print('PASS',fail or 'success',phase)
with tempfile.TemporaryDirectory() as td:
 d=pathlib.Path(td);d.chmod(0o700);c=d/'coordinator.py';c.write_text(source);ad=d/'adapter';ad.write_text(adapter_source);ad.chmod(0o700)
 old=snapshot('old',now+7200,now-100);new=snapshot('new',now+86400,now+7200)
 fake={'old':old,'new':new,'api':'new','web':'new','key':'old','fail':'','log':[],'checks':checks};(d/'fake.json').write_text(json.dumps(fake))
 j=d/'rotation-journal.json';j.write_text(json.dumps({'v':1,'run':'synthetic','phase':'switch_web_key','old':old,'candidate':new}));j.chmod(0o600)
 cmd=['python3',str(c),'--adapter',str(ad),'--state-dir',str(d),'--lock',str(d/'shared.lock')]
 checked=subprocess.run(cmd+['--check-only'],capture_output=True,text=True)
 assert checked.returncode==2 and json.loads((d/'fake.json').read_text())['log']==[]
 res=subprocess.run(cmd,capture_output=True,text=True);assert res.returncode==2
 s=json.loads((d/'fake.json').read_text());assert s['api']==s['web']==s['key']=='old' and json.loads(j.read_text())['phase']=='rolled_back'
 assert s['log'].index('verify_old_web')<s['log'].index('restore_api')
 print('PASS interrupted partial switch recovery and read-only check-only')
 import fcntl
 with open(d/'shared.lock','r+') as lk:
  fcntl.flock(lk,fcntl.LOCK_EX|fcntl.LOCK_NB)
  res=subprocess.run(cmd,capture_output=True,text=True);assert res.returncode==0 and 'BUSY' in res.stdout
 print('PASS shared deployment lock contention no mutation')
