#!/usr/bin/env python3
"""PR258 isolated static A/B and actual synthetic API smoke. NO production mutation."""
import pathlib,json,hashlib,urllib.request,urllib.error,subprocess,re,os,gzip,datetime,uuid,statistics,time,concurrent.futures,threading,http.server,mimetypes,shutil
ROOT=pathlib.Path('/opt/pelak-qa-20261223'); assert pathlib.Path.cwd()==ROOT and ROOT.is_dir() and not ROOT.is_symlink()
config=json.loads((ROOT/'compose.json').read_text()); assert config['name']==ROOT.name and config['networks']['isolated']['internal'] is True and set(config['services'])=={'db','auth','rest','storage','imgproxy'}
def run(cmd,inp=None):return subprocess.run(cmd,input=inp,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True,timeout=60).stdout
def compose(*cmd):return run(['docker','compose','-f',str(ROOT/'compose.json'),'-p',ROOT.name,*cmd])
def sql(s):return compose('exec','-T','db','psql','-X','--username=postgres','--dbname=postgres','--no-psqlrc','-At','--set=ON_ERROR_STOP=1','-c',s).decode().strip()
net=json.loads(run(['docker','network','inspect',ROOT.name+'_isolated']))[0];assert net['Internal'] is True
ids=compose('ps','-q').decode().split();assert len(ids)==5
for c in json.loads(run(['docker','inspect',*ids])):
 assert c['Config']['Labels']['com.docker.compose.project']==ROOT.name and set(c['NetworkSettings']['Networks'])=={ROOT.name+'_isolated'}
 for entries in c['NetworkSettings']['Ports'].values():
  if entries: assert all(x['HostIp']=='127.0.0.1' for x in entries)
phones=['+989120000011','+989120000012','+989120000013'];code='123456'; authenv=config['services']['auth']['environment'];assert authenv['GOTRUE_HOOK_SEND_SMS_ENABLED']=='false' and authenv['GOTRUE_SMS_TEST_OTP']==','.join(x.lstrip('+')+':'+code for x in phones)
assert sorted(str(x).lstrip('+') for x in json.loads(sql('select json_agg(phone order by phone) from auth.users')))==sorted(x.lstrip('+') for x in phones)
conf=json.loads((ROOT/'test-config.json').read_text()); origin='http://127.0.0.1:19080'; anon=conf['anon']
def req(route,method='GET',data=None,token=None):
 assert route.startswith('/') and not route.startswith('//'); r=urllib.request.Request(origin+route,method=method,data=json.dumps(data).encode() if data is not None else None,headers={'apikey':anon,'Authorization':'Bearer '+(token or anon),'Content-Type':'application/json','Accept':'application/json'})
 try:
  with urllib.request.urlopen(r,timeout=15) as x:return x.status,x.read()
 except urllib.error.HTTPError as e:return e.code,e.read()
def obj(r,label):
 assert 200<=r[0]<300,label+' HTTP '+str(r[0]); return json.loads(r[1]) if r[1] else None
def report(msg):print('PASS '+msg,flush=True)
assert obj(req('/healthz'),'QA health')=={'isolated':True};report('private network, 5 containers, exact synthetic users, no real SMS')
def blob(b):return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
def sha(b):return hashlib.sha256(b).hexdigest()
# Reuse only the previously verified 203-file candidate; no production files written.
import ast,tarfile,io
original=(ROOT/'phase258.py').read_bytes()
assert sha(original)=='bc10226318a0063b34162ee0fb652ab537fb85292242d277c822d44a908a90e1'
tree=ast.parse(original.decode())
manifest=next(ast.literal_eval(n.value) for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='MANIFEST' for t in n.targets))
assert len(manifest)==203
sources=[d for d in ROOT.glob('phase258-*') if d.is_dir() and not d.is_symlink() and (d/'candidate/index.html').is_file() and blob((d/'candidate/index.html').read_bytes())=='c4b1c19fcc1b4ffc4326eacc65930bec8b36251c' and (d/'rollback.tar.gz').is_file()]
assert len(sources)==1
source=sources[0];oldroot=ROOT/'web'; oldhash={p:sha((oldroot/p).read_bytes()) for p in ['index.html','pelak-approved-ui.css']}
old_db=sql("select md5(coalesce(string_agg(to_jsonb(l)::text,',' order by id),'')) from public.listings l")
for p,b,s in manifest:
 file=source/'candidate'/p;assert file.is_file() and not file.is_symlink() and file.stat().st_size==s and blob(file.read_bytes())==b,p
with tarfile.open(source/'rollback.tar.gz','r:gz') as f:assert f.extractfile('base-index.html').read()==(source/'base/index.html').read_bytes()
work=ROOT/('phase258-fixed-'+datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%d-%H%M%S')+'-'+uuid.uuid4().hex[:6]);work.mkdir(mode=0o700)
shutil.copytree(source/'base',work/'base');shutil.copytree(source/'candidate',work/'candidate')
u='https://raw.githubusercontent.com/sajadgolzar/pelak-marketplace/82ff5449169a44ef7cbc2c84ca4083ceabbd170d/index.html'
with urllib.request.urlopen(u,timeout=45) as r:
 assert r.geturl()==u; b=r.read(896018)
assert len(b)==896017 and blob(b)=='b443c305a0261675a1334169933bf406109fb7cf'
target=work/'candidate/index.html';target.write_bytes(b);os.chmod(target,0o600)
assert b.count(b'pelak-phase3-critical')==1 and b.count(b'id="pelak-phase3-first-paint"')==1 and b.count(b'<!--PELAK_NEWS_START-->')==1 and b.find(b'id="carsGrid"')<b.find(b'<!--PELAK_NEWS_START-->')
for p,bb,s in manifest:
 if p!='index.html':assert blob((work/'candidate'/p).read_bytes())==bb
report('corrected exact commit plus 202 unchanged assets; recoverable original verified')
class Handler(http.server.BaseHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):
  p=urllib.parse.urlparse(self.path).path.lstrip('/')
  if not p or p.endswith('/'):p+='index.html'
  if p=='car-price':p+=' .html'.replace(' ','')
  target=(self.server.root/p).resolve()
  if not target.is_relative_to(self.server.root) or not target.is_file():self.send_error(404);return
  raw=target.read_bytes();b=gzip.compress(raw,mtime=0) if 'gzip' in self.headers.get('Accept-Encoding','') else raw
  self.send_response(200);self.send_header('Content-Type',mimetypes.guess_type(str(target))[0] or 'application/octet-stream');self.send_header('Content-Length',str(len(b)));self.send_header('Content-Encoding','gzip' if b!=raw else 'identity');self.end_headers();self.wfile.write(b)
import urllib.parse
routes=['/','/all/','/property/','/wanted-cars/','/motorcycles/','/parts/','/services/','/newspaper/','/businesses/','/showrooms/','/sell-car/','/radar.html','/prices/','/car-price','/comparisons/','/pelak-approved-ui.css','/pelak-approved-ui.js','/pelak-category-live.js']
for version in ('base','candidate'):
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);server.root=work/version;th=threading.Thread(target=server.serve_forever,daemon=True);th.start(); times=[]
 try:
  url='http://127.0.0.1:'+str(server.server_port)
  for route in routes:
   with urllib.request.urlopen(url+route,timeout=5) as r:assert r.status==200 and len(r.read())>0
  for n in range(15):
   t=time.perf_counter();r=urllib.request.urlopen(urllib.request.Request(url+'/',headers={'Accept-Encoding':'gzip'}),timeout=10);head=time.perf_counter();data=r.read();end=time.perf_counter();r.close();assert gzip.decompress(data)==(work/version/'index.html').read_bytes();times.append(((head-t)*1000,(end-t)*1000,len(data)))
  print('HTTP '+version+' 18/18 routes, gzip bytes='+str(times[0][2])+' TTFB median_ms='+str(round(statistics.median(x[0] for x in times),2))+' total median_ms='+str(round(statistics.median(x[1] for x in times),2)),flush=True)
 finally:server.shutdown();server.server_close();th.join()
for rpc,payload in [('pelak_search_public_v1',{'p_filters':{}}),('pelak_search_public_v1',{'p_filters':{'q':'QA'}}),('pelak_public_showroom_directory',{}),('pelak_search_storefronts_v1',{'p_category':'business','p_limit':1})]:
 val=obj(req('/rest/v1/rpc/'+rpc,'POST',payload),rpc);assert isinstance(val,list);report('QA API '+rpc)
for key in ('motor','parts','services','newspaper','car_wanted','property','jobs','lost_items','lost_documents','roommates'):
 val=obj(req('/rest/v1/pelak_category_public_listings?select=id,category&category=eq.'+key),'cat '+key);assert isinstance(val,list) and all(x['category']==key for x in val)
report('10 isolated category feeds, no production data')
assert sql("select md5(coalesce(string_agg(to_jsonb(l)::text,',' order by id),'')) from public.listings l")==old_db
assert all(sha((oldroot/p).read_bytes())==h for p,h in oldhash.items())
assert blob((source/'candidate/index.html').read_bytes())=='c4b1c19fcc1b4ffc4326eacc65930bec8b36251c'
print('PR258_FIXED_STAGE_PASS; original QA and DB unchanged; no production writes, no SMS; LCP measured separately in browser CI',flush=True)
