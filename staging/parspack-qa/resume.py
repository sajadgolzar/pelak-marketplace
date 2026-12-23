#!/usr/bin/env python3
"""Resume only the independent synthetic QA project after static init-file permission failure."""
import json, os, pathlib, re, runpy, shutil, subprocess, sys, time
q=runpy.run_path('/tmp/pelak-qa.py'); ROOT=q['ROOT']; PROJECT=q['PROJECT']; COMPOSE=q['COMPOSE']; compose=q['compose']; run=q['run']; query=q['query']; write=q['write']; wait_url=q['wait_url']; PORTS=q['PORTS']; PORT=q['PORT']
assert ROOT==pathlib.Path('/opt/pelak-qa-20261223') and PROJECT=='pelak-qa-20261223'
assert pathlib.Path.cwd()==ROOT and (ROOT/'compose.json').is_file()
config=json.loads((ROOT/'compose.json').read_text());assert config['name']==PROJECT and config['networks']['isolated']['internal'] is True
assert all(s.get('networks')==['isolated'] for s in config['services'].values());assert all(x.startswith('127.0.0.1:') for s in config['services'].values() for x in s.get('ports',[]));assert set(config['volumes'])=={'db','dbconfig','media'}
try:
 if not (ROOT/'qa-db-initialized').exists():
  # The previous fresh DB initialization exited before schema/seed; only these synthetic QA volumes can be reset.
  for i in compose('ps','--all','-q').stdout.decode().split():
   c=json.loads(run(['docker','inspect',i]).stdout)[0];assert c['Config']['Labels']['com.docker.compose.project']==PROJECT
  os.chmod(ROOT/'init',0o755)
  for p in (ROOT/'init').glob('*.sql'):
   assert p.is_file() and not p.is_symlink();os.chmod(p,0o644)
  compose('down','--volumes',timeout=90);print('Only failed fresh QA volume reset; production untouched',flush=True)
  compose('up','-d','--pull','never',timeout=300);wait_url('/health',PORTS['auth']);wait_url('/status',PORTS['storage']);print('Auth and Storage migrations healthy',flush=True)
  ids=compose('ps','-q').stdout.decode().split();assert len(ids)==5
  for i in ids:
   c=json.loads(run(['docker','inspect',i]).stdout)[0];assert c['Config']['Labels']['com.docker.compose.project']==PROJECT;assert set(c['NetworkSettings']['Networks'])=={PROJECT+'_isolated'}
   for p,entries in c['NetworkSettings']['Ports'].items():
    if entries:assert all(e['HostIp']=='127.0.0.1' for e in entries)
  assert json.loads(run(['docker','network','inspect',PROJECT+'_isolated']).stdout)[0]['Internal'] is True
  write(ROOT/'qa-db-initialized',b'ok');print('Separate private network and loopback-only ports verified',flush=True)
 for f in ('schema.sql','platform-addons.sql','buckets.sql','reservation.sql'):
  mark=ROOT/('applied-'+f)
  if mark.exists():continue
  print('Applying '+f+' to isolated DB only',flush=True);query((ROOT/'schema'/f).read_text(),tx=f!='reservation.sql');write(mark,b'ok')
 query("NOTIFY pgrst, 'reload schema';");print('Schema and private policies applied',flush=True)
 if not (ROOT/'gateway.pid').exists():
  shutil.copyfile('/tmp/pelak-qa.py',ROOT/'qa.py');out=open(ROOT/'gateway.log','ab');p=subprocess.Popen([sys.executable,str(ROOT/'qa.py'),'serve'],stdin=subprocess.DEVNULL,stdout=out,stderr=out,start_new_session=True);write(ROOT/'gateway.pid',str(p.pid).encode())
 wait_url('/healthz',PORT);print('Private website running on loopback',flush=True);q['smoke']()
except subprocess.CalledProcessError as e:
 # Log only the last lines of the isolated service failure, with any long token-like strings redacted.
 out=(e.stderr or b'').decode(errors='replace');print('QA isolated command failed:',re.sub(r'[A-Za-z0-9_=-]{32,}','[redacted]',out)[-1400:],flush=True);raise SystemExit(1)
except Exception as e:
 print('QA stopped:',str(e)[:1200],flush=True);raise SystemExit(1)
