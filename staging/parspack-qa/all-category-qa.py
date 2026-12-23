#!/usr/bin/env python3
"""PELAK private ParsPack category matrix. Never connects to public endpoints.

Run from /opt/pelak-qa-20261223 only as an explicit action. Defaults to complete
matrix; --only accepts selected case labels, --plan is entirely offline.
Read only QA infra metadata and three fixture accounts. No config/schema changes,
no real SMS, no privileged token use, no pre-existing media or data removal.
Only newly created synthetic fixtures may be edited/deleted through normal APIs.
"""
import argparse, ast, base64, datetime, http.client, ipaddress, json, os, pathlib, re, secrets, string, subprocess, sys, time, urllib.parse, uuid
from dataclasses import dataclass

ROOT=pathlib.Path('/opt/pelak-qa-20261223')
PROJECT=ROOT.name
PORT=19080
PORTS={'auth':('9999/tcp',19081),'rest':('3000/tcp',19082),'storage':('5000/tcp',19083)}
PHONES=('+989120000011','+989120000012','+989120000013')
OTP='123456'
COMPOSE=['docker','compose','--project-name',PROJECT,'--file',str(ROOT/'compose.json')]
CATEGORY_TABLE='pelak_category_listing_drafts'
PUBLIC_TABLE='pelak_category_public_listings'
BUCKET='pelak-category-photos'
RUN=''.join(secrets.choice(string.ascii_lowercase) for _ in range(10))
JPEG_B64='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCABAAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDMooorI+KCiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKAP/9k='
PHOTO=base64.b64decode(JPEG_B64)

class Failure(Exception):pass
def ensure(ok,label):
 if not ok: raise Failure(label)
def cmd(args,input=None):
 p=subprocess.run(args,input=input,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=30,check=False)
 ensure(p.returncode==0,'Guard command failed')
 return p.stdout.decode()
def safe_uuid(x):
 ensure(isinstance(x,str) and str(uuid.UUID(x))==x,'Unexpected UUID')
 return x
def query_readonly(sql):
 # Called only by guard(), never interpolates untrusted content, no data/schema writes.
 ensure(sql.startswith('SELECT ') and ';' not in sql,'Guard query invalid')
 return cmd(COMPOSE+['exec','-T','db','psql','-X','--username=postgres','--dbname=postgres','--set=ON_ERROR_STOP=1','--no-psqlrc','-At'],('BEGIN READ ONLY; '+sql+'; COMMIT;\n').encode()).splitlines()

def guard():
 ensure(pathlib.Path.cwd().resolve()==ROOT and ROOT.is_dir() and not ROOT.is_symlink(),'Wrong cwd: refuses to run')
 ensure((ROOT/'compose.json').resolve()==ROOT/'compose.json' and (ROOT/'test-config.json').resolve()==ROOT/'test-config.json','Unexpected QA path')
 data=json.loads((ROOT/'compose.json').read_text())
 ensure(data['name']==PROJECT and set(data['services'])=={'db','auth','rest','storage','imgproxy'},'Wrong compose project')
 ensure(data['networks']['isolated']['internal'] is True and all(s['networks']==['isolated'] for s in data['services'].values()),'Compose network not private')
 auth=data['services']['auth']['environment']
 ensure(auth['GOTRUE_SMS_TEST_OTP']==','.join(p.lstrip('+')+':'+OTP for p in PHONES) and auth['GOTRUE_HOOK_SEND_SMS_ENABLED']=='false' and auth['GOTRUE_SMS_TWILIO_AUTH_TOKEN']=='placeholder','SMS fixture safety mismatch')
 for service in data['services']:
  expected=[] if service not in PORTS else [f'127.0.0.1:{PORTS[service][1]}:{PORTS[service][0].split("/")[0]}']
  ensure(data['services'][service].get('ports',[])==expected,'Unexpected compose port')
 ids=cmd(COMPOSE+['ps','-q']).split()
 ensure(len(ids)==5 and all(re.fullmatch('[a-f0-9]{12,64}',i) for i in ids),'QA containers missing')
 network=PROJECT+'_isolated'
 net=json.loads(cmd(['docker','network','inspect','--format','{{json .Internal}}',network]))
 ensure(net is True,'Docker network not isolated')
 seen=set();runtime_backends={}
 for c in ids:
  fmt='{{json .Config.Labels}}\n{{json .NetworkSettings.Networks}}\n{{json .NetworkSettings.Ports}}\n{{json .Mounts}}\n{{json .State.Running}}'
  labels,nets,ports,mounts,running=map(json.loads,cmd(['docker','inspect','--format',fmt,c]).splitlines())
  service=labels.get('com.docker.compose.service');ensure(labels.get('com.docker.compose.project')==PROJECT and service in data['services'] and running,'Container guard failed')
  seen.add(service);ensure(set(nets)=={network},'Unexpected attached network')
  bindings={k:v for k,v in (ports or {}).items() if v}
  expected={} if service not in PORTS else {PORTS[service][0]:[{'HostIp':'127.0.0.1','HostPort':str(PORTS[service][1])}]}
  # Docker suppresses host port mappings for internal networks on this host.
  # Empty bindings or the exact expected loopback binding are both safe.
  ensure(not bindings or bindings==expected,'Unexpected actual published port')
  if service in PORTS:
   ip=nets[network]['IPAddress'];ensure(ipaddress.ip_address(ip).is_private,'Backend IP not private')
   runtime_backends[PORTS[service][1]]=(ip,int(PORTS[service][0].split('/')[0]))
  for mount in mounts:
   if mount['Type']=='bind':ensure(pathlib.Path(mount['Source']).is_relative_to(ROOT),'Foreign bind mount')
   elif mount['Type']=='volume':ensure(mount.get('Name','').startswith(PROJECT+'_'),'Foreign volume')
   else:raise Failure('Foreign mount type')
 ensure(seen==set(data['services']),'Unexpected compose services')
 # bridge.py rewrote the gateway with a literal mapping to these exact live
 # QA container IPs (not public endpoints). Read only that assignment via AST.
 script=ROOT/'qa.py';ensure(script.resolve()==script,'Unexpected gateway script path')
 gateway_source=script.read_text()
 module=ast.parse(gateway_source);first=module.body[0]
 ensure(isinstance(first,ast.Assign) and len(first.targets)==1 and isinstance(first.targets[0],ast.Name) and first.targets[0].id=='QA_BACKENDS','QA gateway mapping missing')
 ensure(ast.literal_eval(first.value)==runtime_backends,'Gateway backend mapping mismatch')
 ensure("http.client.HTTPConnection(*QA_BACKENDS[PORTS['rest']],timeout=10)" in gateway_source and "http.client.HTTPConnection(*QA_BACKENDS[port],timeout=15)" in gateway_source,'Gateway runtime mapping missing')
 pid=(ROOT/'gateway.pid').read_text().strip();ensure(re.fullmatch('[0-9]+',pid),'Bad QA gateway PID')
 argv=pathlib.Path('/proc/'+pid+'/cmdline').read_bytes().split(b'\0')
 ensure(str(ROOT/'qa.py').encode() in argv and b'serve' in argv,'Wrong gateway process')
 listeners=cmd(['ss','-ltnH']).splitlines()
 matches=[x.split()[3] for x in listeners if len(x.split())>3 and x.split()[3].endswith(':'+str(PORT))]
 ensure(matches==['127.0.0.1:'+str(PORT)],'Gateway not exclusively loopback')
 conn=http.client.HTTPConnection('127.0.0.1',PORT,timeout=5);conn.request('GET','/healthz');r=conn.getresponse();b=r.read(1024);conn.close()
 ensure(r.status==200 and json.loads(b)=={'isolated':True},'Wrong QA health endpoint')
 # Confirm no non-fixture auth accounts exist before issuing any sign-in.
 allowed=','.join("'"+p.lstrip('+')+"'" for p in PHONES)
 sql=("SELECT json_build_object('total',(SELECT count(*) FROM auth.users),"
      "'fixture',(SELECT json_agg(json_build_object('id',u.id,'phone',ltrim(u.phone,'+'),'role',coalesce(a.role::text,''),'confirmed',u.phone_confirmed_at IS NOT NULL)) FROM auth.users u LEFT JOIN public.admin_roles a ON a.user_id=u.id WHERE ltrim(u.phone,'+') IN ("+allowed+")),"
      "'counts',(SELECT coalesce(json_object_agg(owner_id,c),'{}'::json) FROM (SELECT owner_id,count(*) c FROM pelak_category_private.draft_reservations_v2 WHERE created_at>=now()-interval '24 hours' GROUP BY owner_id) x),"
      "'active',(SELECT coalesce(json_object_agg(owner_id,c),'{}'::json) FROM (SELECT owner_id,count(*) c FROM pelak_category_private.draft_reservations_v2 WHERE canceled_at IS NULL AND materialized_at IS NULL AND expires_at>now() GROUP BY owner_id) x))")
 lines=query_readonly(sql);raw=[x.strip() for x in lines if x.lstrip().startswith('{')]
 ensure(len(raw)==1,'Fixture guard query unexpected');out=json.loads(raw[0])
 ensure(out['total']==3 and isinstance(out['fixture'],list) and len(out['fixture'])==3,'QA contains unexpected account set')
 byphone={x['phone']:x for x in out['fixture']}
 ensure(set(byphone)=={p.lstrip('+') for p in PHONES},'Fixture phones mismatch')
 for i,p in enumerate(PHONES):
  x=byphone[p.lstrip('+')];safe_uuid(x['id'])
  ensure(x['confirmed'] and (x['role']=='super_admin' if i==2 else x['role']==''),'Fixture role mismatch')
 cfg=json.loads((ROOT/'test-config.json').read_text())
 anon=cfg['anon'];ensure(isinstance(anon,str) and len(anon)>30 and anon.count('.')==2,'Unexpected local test token')
 claim=json.loads(base64.urlsafe_b64decode(anon.split('.')[1]+'==='));ensure(claim.get('role')=='anon','Not QA anonymous token')
 return anon,byphone,out['counts'],out['active']

@dataclass
class Reply:
 code:int
 body:bytes
 ms:int
 def json(self):
  if not self.body:return None
  try:return json.loads(self.body)
  except Exception:raise Failure('Unexpected API JSON response') from None
@dataclass
class Actor:
 id:str
 token:str
 phone:str
class API:
 def __init__(self,key):self.key=key
 def req(self,path,method='GET',actor=None,data=None,typ='application/json',prefer=None):
  ensure(path.startswith('/') and not path.startswith('//') and not re.search(r'[\r\n]',path),'Rejected target path')
  h={'Accept':'application/json','Content-Type':typ,'apikey':self.key,'Authorization':'Bearer '+(actor.token if actor else self.key)}
  if prefer:h['Prefer']=prefer
  body=data if isinstance(data,bytes) else json.dumps(data,ensure_ascii=False).encode() if data is not None else None
  c=http.client.HTTPConnection('127.0.0.1',PORT,timeout=15);t=time.monotonic()
  try:
   c.request(method,path,body,h);r=c.getresponse();b=r.read(10*1024*1024+1);ensure(len(b)<=10*1024*1024,'Fixture response too large');return Reply(r.status,b,round((time.monotonic()-t)*1000))
  finally:c.close()
 def rpc(self,name,body,actor=None):
  ensure(re.fullmatch('pelak_[a-z0-9_]+|admin_change_listing_status',name),'Unexpected RPC target')
  return self.req('/rest/v1/rpc/'+name,'POST',actor,data=body)
 def account(self,p,expected):
  ensure(p in PHONES,'Refuses non-fixture phone')
  good(self.req('/auth/v1/otp','POST',data={'phone':p,'create_user':False}),'fixture OTP')
  j=good(self.req('/auth/v1/verify','POST',data={'phone':p,'token':OTP,'type':'sms'}),'fixture verify').json()
  ensure(j['user']['id']==expected and j['user']['phone_confirmed_at'],'Authenticated wrong fixture')
  return Actor(expected,j['access_token'],p)
 def rows(self,table,rid,actor=None,cols='*'):
  safe_uuid(rid)
  return self.req('/rest/v1/'+table+'?'+urllib.parse.urlencode({'select':cols,'id':'eq.'+rid}),actor=actor)
 def patch(self,table,rid,actor,fields):
  return self.req('/rest/v1/'+table+'?id=eq.'+safe_uuid(rid),'PATCH',actor,data=fields,prefer='return=representation')
 def upload(self,path,actor=None,*,bucket=BUCKET,photo=PHOTO,typ='image/jpeg'):
  return self.req('/storage/v1/object/'+bucket+'/'+urllib.parse.quote(path,safe='/'),'POST',actor,data=photo,typ=typ)
 def sign(self,path,actor=None,bucket=BUCKET):
  return self.req('/storage/v1/object/sign/'+bucket+'/'+urllib.parse.quote(path,safe='/'),'POST',actor,data={'expiresIn':60})
 def signed_bytes(self,path,actor=None,bucket=BUCKET):
  s=good(self.sign(path,actor,bucket),'sign photo').json()['signedURL']
  ensure(isinstance(s,str) and s.startswith('/') and not s.startswith('//'),'Invalid signed path')
  s=s if s.startswith('/storage/v1/') else '/storage/v1'+s
  return good(self.req(s),'read signed bytes').body
 def delete_new_photo(self,path,actor,bucket=BUCKET):
  return self.req('/storage/v1/object/'+bucket,'DELETE',actor,data={'prefixes':[path]})

def good(r,label):
 ensure(200<=r.code<300,f'{label} HTTP {r.code}')
 return r
def denied(r,label):
 ensure(400<=r.code<500,f'{label}: expected 4xx got {r.code}')
def invisible(r,label):
 if r.code in (400,401,403,404):return
 ensure(good(r,label).json()==[],label+' unexpectedly visible')
def row(r,label):
 j=good(r,label).json();ensure(isinstance(j,list) and len(j)==1,label+' wrong row count');return j[0]
def status(a,rid,expected,api,table=CATEGORY_TABLE,column='status'):
 j=row(api.rows(table,rid,a,'id,'+column),'read fixture status');ensure(j[column]==expected,'Wrong fixture state')

# Exact current active category/form field names and intent semantics.
# amount None is deliberate for rental and non-priced listings.
PROP={'نوع ملک':'آپارتمان','محله':'محله آزمایشی'}
SERVICE={'رستهٔ شغلی':'electrician','شرح خدمات':'شرح خدمات کاملاً مصنوعی و آزمایشی','محدودهٔ خدمت':'رشت'}
CASES=[
 ('property_sale','property','offer',{**PROP,'نوع معامله':'فروش'},100000,True),
 ('property_rent','property','offer',{**PROP,'نوع معامله':'رهن و اجاره','مبلغ رهن یا ودیعه (تومان)':'100000','اجاره ماهانه (تومان)':'1000'},None,True),
 ('property_buy','property','wanted',{**PROP,'نوع درخواست خرید یا اجاره':'خرید'},100000,False),
 ('property_wanted_rent','property','wanted',{**PROP,'نوع درخواست خرید یا اجاره':'رهن و اجاره','حداکثر ودیعه (تومان)':'100000','حداکثر اجاره ماهانه (تومان)':'1000'},None,False),
 ('motor_offer','motor','offer',{'مدل':'موتور آزمایشی','سال ساخت':'1404','کارکرد (کیلومتر)':'1000'},100000,True),
 ('motor_wanted','motor','wanted',{'مدل موردنظر':'موتور آزمایشی','حدود سال ساخت':'1404'},100000,False),
 ('parts_offer','parts','offer',{'نام قطعه':'قطعه آزمایشی','سازگار با چه خودرویی؟':'پژو','وضعیت قطعه':'نو'},100000,True),
 ('parts_wanted','parts','wanted',{'نام قطعه':'قطعه آزمایشی','سازگار با چه خودرویی؟':'پژو','وضعیت موردنظر':'نو'},100000,False),
 ('services_offer','services','offer',SERVICE,100000,False),
 ('services_wanted','services','wanted',SERVICE,None,False),
 ('car_wanted','car_wanted','wanted',{'برند و مدل موردنظر':'پژو ۲۰۷','حدود سال ساخت':'۱۴۰۴','توضیحات':'درخواست مصنوعی آزمایشی'},100000,False),
 ('newspaper','newspaper','offer',{'متن آگهی':'متن کاملاً مصنوعی و آزمایشی جهت سنجش مسیر ثبت'},None,True),
 ('jobs','jobs','offer',{'نام کارفرما':'شرکت آزمایشی','رستهٔ شغلی':'electrician','نوع همکاری':'تمام‌وقت','شیوهٔ کار':'حضوری','شرح موقعیت':'این موقعیت کاملاً آزمایشی است و آگهی واقعی نیست'},None,False),
 ('lost_items','lost_items','offer',{'وضعیت':'گمشده','نوع وسیله':'وسیله مصنوعی','محدودهٔ تقریبی':'رشت','توضیحات':'فقط متن آزمایشی و بدون اطلاعات واقعی'},None,False),
 ('lost_documents','lost_documents','offer',{'نوع مدرک':'مدرک خودرو','محدودهٔ تقریبی':'رشت','توضیحات':'فقط متن آزمایشی و بدون اطلاعات واقعی'},None,False),
 ('roommates','roommates','offer',{'نوع درخواست':'دنبال هم‌خانه‌ام','محلهٔ تقریبی':'محله آزمایشی','توضیحات':'فقط متن آزمایشی و بدون اطلاعات واقعی'},None,False)
]
def encode_details(d):return json.dumps(d,ensure_ascii=False,separators=(',',':'))
def run_category(api,owner,other,staff,case):
 label,cat,intent,details,amount,with_photo=case
 attempt=str(uuid.uuid4());args={'p_category':cat,'p_attempt_id':attempt}
 r=good(api.rpc('pelak_category_reserve_draft_v2',args,owner),'reserve').json()
 rid=safe_uuid(r['id']);ensure(r['state']=='reserved' and r['category']==cat,'Bad reservation')
 again=good(api.rpc('pelak_category_reserve_draft_v2',args,owner),'replay reserve').json();ensure(again['id']==rid,'Reservation duplicated')
 invisible(api.rows(CATEGORY_TABLE,rid,owner),'No phantom row before form')
 invisible(api.rows(PUBLIC_TABLE,rid),'No public preupload')
 paths=[]
 if with_photo:
  path=rid+'/'+str(uuid.uuid4())+'.jpg'
  denied(api.upload(rid+'/'+str(uuid.uuid4())+'.jpg',other),'cross-owner upload')
  denied(api.upload(rid+'/invalid.jpg',owner),'invalid path')
  denied(api.upload(rid+'/'+str(uuid.uuid4())+'.jpg',owner,photo=b'not-an-image',typ='text/plain'),'invalid MIME')
  good(api.upload(path,owner),'upload photo');paths=[path]
  denied(api.sign(path,other),'other private sign')
  denied(api.sign(path,staff),'admin cannot read preupload')
  denied(api.sign(path),'anonymous private sign')
  ensure(api.signed_bytes(path,owner)==PHOTO,'Private preupload bytes differ')
  # Delete test only with newly generated, unattached object; cross-owner delete may return empty 2xx.
  extra=rid+'/'+str(uuid.uuid4())+'.jpg'
  good(api.upload(extra,owner),'extra photo upload')
  req=api.delete_new_photo(extra,other);ensure(req.code<500,'Cross-owner delete server error')
  ensure(api.signed_bytes(extra,owner)==PHOTO,'Other owner deleted private photo')
  good(api.delete_new_photo(extra,owner),'owner delete new unlinked photo')
  denied(api.sign(extra,owner),'deleted photo unavailable')
 elif cat=='lost_documents':
  denied(api.upload(rid+'/'+str(uuid.uuid4())+'.jpg',owner),'documents image prohibited')
 title='آگهی مصنوعی آزمایشی '+RUN+' '+label.replace('_',' ')
 mat={'p_reservation_id':rid,'p_category':cat,'p_title':title,'p_city':'رشت','p_details':encode_details(details),'p_intent':intent,'p_amount_toman':amount,'p_share_verified_phone':True,'p_photo_paths':paths}
 denied(api.rpc('pelak_category_materialize_draft_v2',mat,other),'Cross-owner materialize')
 denied(api.rpc('pelak_category_materialize_draft_v2',{**mat,'p_title':''},owner),'Missing mandatory title')
 denied(api.rpc('pelak_category_materialize_draft_v2',{**mat,'p_photo_paths':[str(uuid.uuid4())+'/'+str(uuid.uuid4())+'.jpg']},owner),'Foreign photo path')
 first=good(api.rpc('pelak_category_materialize_draft_v2',mat,owner),'materialize').json();ensure(first['id']==rid and first['status']=='draft','Bad first draft')
 replay=good(api.rpc('pelak_category_materialize_draft_v2',{**mat,'p_title':'tamper'},owner),'materialize retry').json()
 ensure(replay['id']==rid and replay['title']==title,'Materialization replay modified draft')
 invisible(api.rows(CATEGORY_TABLE,rid),'Anonymous private draft')
 invisible(api.rows(CATEGORY_TABLE,rid,other),'Cross-owner private draft')
 invisible(api.rows(PUBLIC_TABLE,rid),'Draft not yet public')
 if paths:ensure(api.signed_bytes(paths[0],staff)==PHOTO,'Reviewer cannot access attached draft')
 # Negative validation uses same new row; restore immediately after rejection.
 if cat in ('property','newspaper','jobs','services','lost_items','roommates','lost_documents'):
  bad=dict(details)
  if cat=='property':bad['نوع ملک']='invalid'
  elif cat=='newspaper':bad['متن آگهی']='x'
  elif cat=='jobs':bad['شیوهٔ کار']='invalid'
  elif cat=='services':bad['رستهٔ شغلی']='invalid'
  elif cat=='lost_items':bad['وضعیت']='invalid'
  elif cat=='roommates':bad['نوع درخواست']='invalid'
  else:bad['توضیحات']='شناسه مصنوعی ۱۲۳۴۵۶۷۸۹۰'
  good(api.patch(CATEGORY_TABLE,rid,owner,{'details':encode_details(bad)}),'save invalid draft')
  denied(api.rpc('pelak_category_draft_submit',{'p_id':rid},owner),'reject invalid category-specific data')
  status(owner,rid,'draft',api)
  good(api.patch(CATEGORY_TABLE,rid,owner,{'details':mat['p_details']}),'restore valid draft')
 denied(api.rpc('pelak_category_draft_submit',{'p_id':rid},other),'Cross-owner submit')
 denied(api.rpc('pelak_category_approve',{'p_id':rid},owner),'Self-approval prohibited')
 good(api.rpc('pelak_category_draft_submit',{'p_id':rid},owner),'submit')
 status(owner,rid,'pending',api);invisible(api.rows(PUBLIC_TABLE,rid),'Pending not public')
 denied(api.rpc('pelak_category_draft_return',{'p_id':rid},other),'Non-admin return')
 good(api.rpc('pelak_category_draft_return',{'p_id':rid},staff),'Admin return')
 status(owner,rid,'returned',api)
 edited=title+' اصلاح'
 denied_patch=api.patch(CATEGORY_TABLE,rid,other,{'title':'tamper'})
 if denied_patch.code <400:ensure(denied_patch.json()==[],'Cross-owner edit succeeded')
 else:ensure(denied_patch.code<500,'Cross-owner edit server error')
 good(api.patch(CATEGORY_TABLE,rid,owner,{'title':edited}),'Owner edit returned')
 good(api.rpc('pelak_category_draft_submit',{'p_id':rid},owner),'Owner resubmit')
 status(owner,rid,'pending',api)
 denied(api.rpc('pelak_category_approve',{'p_id':rid},other),'Non-admin publish')
 good(api.rpc('pelak_category_approve',{'p_id':rid},staff),'Admin approve')
 status(owner,rid,'approved',api)
 p=row(api.rows(PUBLIC_TABLE,rid),'Anonymous published listing')
 ensure(p['category']==cat and p['intent']==intent and p['title']==edited and p['contact_phone']==owner.phone,'Public fields mismatch')
 ensure('owner_id' not in p and p['photo_paths']==paths,'Unexpected private columns or paths')
 if paths:ensure(api.signed_bytes(paths[0])==PHOTO,'Public approved photo differs')
 # For public listing we leave the synthetic approved row in test stack.
 return rid

def run_vehicle(api,owner,other,staff):
 rid=str(uuid.uuid4());title='خودرو آزمایشی پلاک '+RUN
 payload={'id':rid,'user_id':owner.id,'title':title,'make':'Peugeot','model':'207','year':2025,'mileage_km':1000,'price':1000000000,'currency':'IRR','country':'ایران','city':'رشت','description':'فقط داده مصنوعی و آزمایشی','vehicle_status':'ready','listing_status':'draft','body_condition':'clean','technical_condition':'healthy','seller_phone':owner.phone,'seller_contact_consent':True}
 good(api.req('/rest/v1/listings','POST',owner,data=payload),'Vehicle draft')
 invisible(api.rows('listings',rid),'anonymous vehicle draft')
 invisible(api.rows('listings',rid,other),'cross-owner vehicle draft')
 denied(api.rpc('pelak_submit_draft_for_review',{'p_listing_id':rid},owner),'Missing vehicle photo')
 denied(api.rpc('pelak_submit_draft_for_review',{'p_listing_id':rid},other),'Other vehicle submit')
 path=owner.id+'/'+str(uuid.uuid4())+'.jpg'
 good(api.upload(path,owner,bucket='car-images'),'vehicle private upload')
 denied(api.sign(path,other,'car-images'),'other vehicle photo signing')
 denied(api.sign(path,None,'car-images'),'anonymous vehicle photo signing')
 ensure(api.signed_bytes(path,owner,'car-images')==PHOTO,'Vehicle private bytes mismatch')
 good(api.patch('listings',rid,owner,{'image_paths':[path],'title':title+' اصلاح'}),'vehicle edit')
 for i in range(2):ensure(good(api.rpc('pelak_submit_draft_for_review',{'p_listing_id':rid},owner),'vehicle submit replay').json() is True,'Vehicle submit returned false')
 invisible(api.rows('listings',rid),'Pending vehicle not public')
 denied(api.rpc('admin_change_listing_status',{'p_listing_id':rid,'p_new_status':'published'},other),'Vehicle non-admin approval')
 ensure(good(api.rpc('pelak_admin_approve_listing_photos',{'p_listing_id':rid},staff),'Vehicle photo approval').json() is True,'Photo approve returned false')
 ensure(good(api.rpc('admin_change_listing_status',{'p_listing_id':rid,'p_new_status':'published'},staff),'Vehicle approve').json() is True,'Vehicle approve returned false')
 status(owner,rid,'published',api,'listings','listing_status')
 p=row(api.rows('listings',rid,cols='id,title,listing_status'),'Vehicle public row');ensure(p['title']==title+' اصلاح' and p['listing_status']=='published','Public vehicle mismatch')
 ensure(api.signed_bytes(path,None,'car-images')==PHOTO,'Vehicle public bytes mismatch')
 # No direct duplicate PK insertion occurs; duplicate client insert intentionally denied.
 return rid

def storefront(api,owner,other,staff,category):
 # Existing storefront(s) in this fixture may occupy the unique owner/category slot.
 # Do not mutate them; skip explicitly. Only newly inserted fixture is changed below.
 qs=urllib.parse.urlencode({'select':'id','owner_id':'eq.'+owner.id,'category':'eq.'+category})
 existing=good(api.req('/rest/v1/pelak_storefront_drafts?'+qs,actor=owner),'check own synthetic slot').json()
 if existing:raise Failure('Existing fixture storefront; cannot create without modifying it')
 name='فروشگاه آزمایشی '+RUN+' '+category
 fields={'category':category,'name':name,'city':'رشت','neighborhood':'آزمایشی','description':'صرفاً داده مصنوعی','share_verified_phone':True}
 if category=='business':fields['trade_key']='electrician'
 r=good(api.req('/rest/v1/pelak_storefront_drafts','POST',owner,data=fields,prefer='return=representation'),'Create storefront').json()
 ensure(isinstance(r,list) and len(r)==1,'Bad storefront insert');rid=safe_uuid(r[0]['id'])
 invisible(api.rows('pelak_storefront_drafts',rid,other),'other storefront private')
 invisible(api.rows('pelak_public_category_storefronts',rid),'Storefront pending not public')
 denied(api.rpc('pelak_storefront_review',{'p_id':rid,'p_return':False},other),'other storefront submit')
 good(api.rpc('pelak_storefront_review',{'p_id':rid,'p_return':False},owner),'storefront submit')
 status(owner,rid,'pending',api,'pelak_storefront_drafts')
 denied(api.rpc('pelak_storefront_publish',{'p_id':rid,'p_publish':True},other),'Storefront unauthorized publish')
 good(api.rpc('pelak_storefront_review',{'p_id':rid,'p_return':True},staff),'Storefront return')
 status(owner,rid,'returned',api,'pelak_storefront_drafts')
 good(api.patch('pelak_storefront_drafts',rid,owner,{'name':name+' اصلاح'}),'Storefront edit')
 good(api.rpc('pelak_storefront_review',{'p_id':rid,'p_return':False},owner),'Storefront resubmit')
 good(api.rpc('pelak_storefront_publish',{'p_id':rid,'p_publish':True},staff),'Storefront approve')
 status(owner,rid,'approved',api,'pelak_storefront_drafts')
 p=row(api.rows('pelak_public_category_storefronts',rid),'Storefront public')
 ensure(p['name']==name+' اصلاح' and p['category']==category and p['contact_phone']==owner.phone,'Wrong storefront public fields')
 return rid

def abandoned_media(api,owner,other,staff):
 r=good(api.rpc('pelak_category_reserve_draft_v2',{'p_category':'parts','p_attempt_id':str(uuid.uuid4())},owner),'Abandoned reserve').json()
 rid=safe_uuid(r['id']);path=rid+'/'+str(uuid.uuid4())+'.jpg'
 good(api.upload(path,owner),'New abandoned photo')
 ensure(good(api.rpc('pelak_category_reservation_cancel_v2',{'p_reservation_id':rid},other),'Other cancel denial').json() is False,'Other reservation cancel succeeded')
 ensure(good(api.rpc('pelak_category_reservation_cancel_v2',{'p_reservation_id':rid},owner),'Owner cancel').json() is True,'Owner cancel failed')
 a=good(api.rpc('pelak_category_abandoned_photos_v2',{},owner),'Owner abandoned list').json()
 b=good(api.rpc('pelak_category_abandoned_photos_v2',{},other),'Other abandoned list').json()
 ensure(any(x['path']==path for x in a) and not any(x['path']==path for x in b),'Abandoned photo ownership confusion')
 good(api.delete_new_photo(path,owner),'Owner explicitly delete new abandoned photo')
 denied(api.sign(path,owner),'Abandoned deleted photo unavailable')
 return rid

def main():
 labels=['vehicle']+[x[0] for x in CASES]+['storefront_'+c for c in ('motor','parts','property','business')]+['abandoned_media']
 ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--plan',action='store_true');ap.add_argument('--only',nargs='+',choices=labels);args=ap.parse_args()
 selected=args.only or labels
 if args.plan:
  # Offline only: no Docker/HTTP/file secret access.
  ensure(len(labels)==22 and len(set(labels))==22,'Duplicate test labels')
  ensure(PHOTO[:2]==b'\xff\xd8' and PHOTO[-2:]==b'\xff\xd9','Invalid embedded JPEG')
  for x in CASES:ensure(len(encode_details(x[3]))<=1500,'Details too long')
  print(json.dumps({'mode':'offline-plan','selected':selected,'active_category_intents':len(CASES),'real_network':False,'fixture_jpeg_bytes':len(PHOTO)}));return
 anon,fixtures,counts,active=guard()
 api=API(anon);actors=[api.account(p,fixtures[p.lstrip('+')]['id']) for p in PHONES]
 staff=actors[-1];owner,other=actors[:2]
 denied(api.rpc('pelak_category_reservation_ready_v2',{}),'Anonymous reservation RPC')
 for a in (owner,other):ensure(good(api.rpc('pelak_category_reservation_ready_v2',{},a),'Authenticated readiness').json() is True,'Reservation capability disabled')
 report=[]
 def execute(label,fn):
  if label not in selected:return
  start=time.monotonic()
  try:
   rid=fn();report.append({'path':label,'outcome':'pass','ms':round((time.monotonic()-start)*1000)})
   print('PASS',label,flush=True)
  except Failure as e:
   # Only explicit labels and HTTP status from our assertions; no API response/token/record IDs.
   report.append({'path':label,'outcome':'fail','reason':str(e)[:160],'ms':round((time.monotonic()-start)*1000)})
   print('FAIL',label,str(e)[:160],flush=True)
  except Exception as e:
   report.append({'path':label,'outcome':'fail','reason':type(e).__name__,'ms':round((time.monotonic()-start)*1000)})
   print('FAIL',label,type(e).__name__,flush=True)
 execute('vehicle',lambda:run_vehicle(api,owner,other,staff))
 # Respect reservation quotas (10 per account/day; 3 open). Distribute 16 paths among two users.
 for idx,case in enumerate(CASES):
  if case[0] not in selected:continue
  # Alternate and choose a fixture below quota; no metadata modification to bypass limits.
  aa,bb=(owner,other) if idx%2==0 else (other,owner)
  if counts.get(aa.id,0)>=10:aa,bb=bb,aa
  if counts.get(aa.id,0)>=10 or active.get(aa.id,0)>=3:
   report.append({'path':case[0],'outcome':'blocked','reason':'existing reservation quota'});print('BLOCKED',case[0],flush=True);continue
  counts[aa.id]=counts.get(aa.id,0)+1
  before=len(report)
  execute(case[0],lambda aa=aa,bb=bb,case=case:run_category(api,aa,bb,staff,case))
  if len(report)>before and report[-1]['outcome']=='fail':active[aa.id]=active.get(aa.id,0)+1
 for cat in ('motor','parts','property','business'):
  execute('storefront_'+cat,lambda cat=cat:storefront(api,owner,other,staff,cat))
 if 'abandoned_media' in selected:
  aa,bb=(other,owner) if counts.get(other.id,0)<10 else (owner,other)
  if counts.get(aa.id,0)>=10 or active.get(aa.id,0)>=3:report.append({'path':'abandoned_media','outcome':'blocked','reason':'reservation quota'})
  else:execute('abandoned_media',lambda:abandoned_media(api,aa,bb,staff))
 result={'run':RUN,'private':True,'paths':report,'passed':sum(x['outcome']=='pass' for x in report),'failed':sum(x['outcome']=='fail' for x in report),'blocked':sum(x['outcome']=='blocked' for x in report),'exclusions':['stay inactive','unverified account (only 3 existing synthetic accounts permitted)','browser and actual SMS','JPEG MIME spoofing content sniff not asserted','pre-existing daily quota not bypassed']}
 out=ROOT/('all-category-qa-'+RUN+'.json')
 fd=os.open(out,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
 with os.fdopen(fd,'w') as f:json.dump(result,f,ensure_ascii=False,indent=2)
 print(json.dumps(result,ensure_ascii=False),flush=True)
 if result['failed'] or result['blocked']:raise SystemExit(1)
if __name__=='__main__':
 try:main()
 except Failure as e:print('QA STOPPED:',str(e)[:160],flush=True);raise SystemExit(1)
 except Exception as e:print('QA STOPPED:',type(e).__name__,flush=True);raise SystemExit(1)
