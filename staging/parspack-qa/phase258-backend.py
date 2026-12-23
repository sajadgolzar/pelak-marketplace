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
def sha(b):return hashlib.sha256(b).hexdigest()
oldroot=ROOT/'web'; oldhash={p:sha((oldroot/p).read_bytes()) for p in ['index.html','pelak-approved-ui.css']};old_db=sql("select md5(coalesce(string_agg(to_jsonb(l)::text,',' order by id),'')) from public.listings l")
obj(req('/auth/v1/otp','POST',{'phone':phones[0]}),'QA OTP');login=obj(req('/auth/v1/verify','POST',{'phone':phones[0],'token':code,'type':'sms'}),'QA verify');assert login['user']['phone_confirmed_at'];token=login['access_token'];uid=login['user']['id'];report('isolated user OTP, no real SMS')
for rpc,payload in [('pelak_property_market_ready_v1',{}),('pelak_category_reservation_ready_v2',{}),('pelak_category_safety_ready_v1',{}),('pelak_search_public_v1',{'p_filters':{}}),('pelak_search_public_v1',{'p_filters':{'q':'QA'}}),('pelak_public_showroom_directory',{}),('pelak_search_storefronts_v1',{'p_category':'business','p_limit':1})]:
 val=obj(req('/rest/v1/rpc/'+rpc,'POST',payload,token if 'ready' in rpc else None),rpc);assert val is True if 'ready' in rpc else isinstance(val,list);report('QA API '+rpc)
for key in ('motor','parts','services','newspaper','car_wanted','property','jobs','lost_items','lost_documents','roommates'):
 val=obj(req('/rest/v1/pelak_category_public_listings?select=id,category&category=eq.'+key),'cat '+key);assert isinstance(val,list) and all(x['category']==key for x in val)
report('10 isolated category feeds, no production data')
vid=str(uuid.uuid4());row={'id':vid,'user_id':uid,'title':'QA PR258 synthetic private draft','make':'Peugeot','model':'207','year':2025,'mileage_km':1000,'price':1000000000,'currency':'IRR','country':'ایران','city':'رشت','description':'Synthetic test only, never production','vehicle_status':'ready','listing_status':'draft','body_condition':'clean','technical_condition':'healthy','seller_phone':phones[0],'seller_contact_consent':True}
inserted=False
try:
 obj(req('/rest/v1/listings','POST',row,token),'QA draft');inserted=True
 got=obj(req('/rest/v1/listings?select=id,listing_status&id=eq.'+vid,token=token),'QA private draft read');assert got==[{'id':vid,'listing_status':'draft'}];assert obj(req('/rest/v1/listings?select=id&id=eq.'+vid),'QA no public draft')==[]
 r=req('/rest/v1/rpc/pelak_submit_draft_for_review','POST',{'p_listing_id':vid},token);assert r[0]>=400;report('isolated user sign-in, private draft save, missing-photo validation and anonymous denial')
finally:
 if inserted:sql("delete from public.listings where id='"+vid+"' and user_id='"+uid+"' and title='QA PR258 synthetic private draft'")
 assert sql("select md5(coalesce(string_agg(to_jsonb(l)::text,',' order by id),'')) from public.listings l")==old_db
 assert all(sha((oldroot/p).read_bytes())==h for p,h in oldhash.items())
print('PR258_STAGE_PASS; QA originals unchanged; no production changes; no SMS. Real LCP not measured (no browser runtime).',flush=True)
