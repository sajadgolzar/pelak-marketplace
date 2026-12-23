#!/usr/bin/env python3
"""Resume only the private QA backend after Docker internal networking suppressed published ports."""
import hashlib,http.client,ipaddress,json,os,pathlib,re,runpy,shutil,subprocess,sys,time,urllib.request
q=runpy.run_path('/tmp/pelak-qa.py'); ROOT=q['ROOT'];PROJECT=q['PROJECT'];compose=q['compose'];run=q['run'];query=q['query'];write=q['write'];PORT=q['PORT'];PORTS=q['PORTS']
assert ROOT==pathlib.Path('/opt/pelak-qa-20261223') and PROJECT=='pelak-qa-20261223' and pathlib.Path.cwd()==ROOT
config=json.loads((ROOT/'compose.json').read_text()); assert config['name']==PROJECT and config['networks']['isolated']['internal'] is True
net=PROJECT+'_isolated'
assert json.loads(run(['docker','network','inspect',net]).stdout)[0]['Internal'] is True
mapping={}
try:
 ids=compose('ps','-q').stdout.decode().split();assert len(ids)==5
 for i in ids:
  c=json.loads(run(['docker','inspect',i]).stdout)[0];labels=c['Config']['Labels'];assert labels['com.docker.compose.project']==PROJECT and c['State']['Running'];assert set(c['NetworkSettings']['Networks'])=={net}
  for entries in (c['NetworkSettings']['Ports'] or {}).values():
   if entries:assert all(e['HostIp']=='127.0.0.1' for e in entries)
  svc=labels['com.docker.compose.service']
  if svc in PORTS:
   ip=c['NetworkSettings']['Networks'][net]['IPAddress']; assert ipaddress.ip_address(ip).is_private
   mapping[PORTS[svc]]=(ip,{'auth':9999,'rest':3000,'storage':5000}[svc])
 assert set(mapping)==set(PORTS.values())
 print('Five running QA services, private bridge and no public ports verified',flush=True)
 for svc,path in [('auth','/health'),('storage','/status')]:
  host,port=mapping[PORTS[svc]]
  c=http.client.HTTPConnection(host,port,timeout=6);t=time.perf_counter();c.request('GET',path);r=c.getresponse();r.read();print(svc+' health HTTP '+str(r.status)+' '+str(round((time.perf_counter()-t)*1000,1))+' ms',flush=True);assert r.status==200;c.close()
 write(ROOT/'qa-db-initialized',b'ok')
 for f in ('schema.sql','platform-addons.sql','buckets.sql','reservation.sql'):
  mark=ROOT/('applied-'+f)
  if mark.exists():continue
  print('Applying '+f+' to isolated DB only',flush=True);query((ROOT/'schema'/f).read_text(),tx=f!='reservation.sql');write(mark,b'ok')
 query("NOTIFY pgrst, 'reload schema';");print('Schema and private policies applied',flush=True)
 assert not (ROOT/'gateway.pid').exists()
 src=pathlib.Path('/tmp/pelak-qa.py').read_text()
 a="http.client.HTTPConnection(HOST,PORTS['rest'],timeout=10)";b="http.client.HTTPConnection(HOST,port,timeout=15)"
 assert src.count(a)==1 and src.count(b)==1
 src="QA_BACKENDS="+repr(mapping)+"\n"+src.replace(a,"http.client.HTTPConnection(*QA_BACKENDS[PORTS['rest']],timeout=10)").replace(b,"http.client.HTTPConnection(*QA_BACKENDS[port],timeout=15)")
 compile(src,str(ROOT/'qa.py'),'exec');write(ROOT/'qa.py',src.encode())
 out=open(ROOT/'gateway.log','ab');p=subprocess.Popen([sys.executable,str(ROOT/'qa.py'),'serve'],stdin=subprocess.DEVNULL,stdout=out,stderr=out,start_new_session=True);write(ROOT/'gateway.pid',str(p.pid).encode())
 q['wait_url']('/healthz',PORT);print('Private website running on loopback',flush=True);q['smoke']()
except Exception as e:
 print('QA stopped:',re.sub(r'[A-Za-z0-9_=-]{32,}','[redacted]',str(e))[:1100],flush=True);raise SystemExit(1)
