#!/usr/bin/env python3
"""PR255 QA, synthetic-only; never publish or touch production services."""
import pathlib, json, os, sys, re, hashlib, base64, urllib.request, tarfile, datetime, uuid, subprocess, shutil
ORIGINAL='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'
SECOND='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUEBAQEAwUEBAQGBQUGCA0ICAcHCBALDAkNExAUExIQEhIUFx0ZFBYcFhISGiMaHB4fISEhFBkkJyQgJh0gISD/2wBDAQUGBggHCA8ICA8gFRIVICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICD/wAARCAC0AUADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDlKKKK+dPeCiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooA//9k='
MASKED='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUEBAQEAwUEBAQGBQUGCA0ICAcHCBALDAkNExAUExIQEhIUFx0ZFBYcFhISGiMaHB4fISEhFBkkJyQgJh0gISD/2wBDAQUGBggHCA8ICA8gFRIVICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICD/wAARCAC0AUADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD53oooroMQooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiqOqSPHaq0bsh3gZU47GgC9RXM/abn/n4l/77NH2m5/5+Jf++zSuFjpqK5n7Tc/8/Ev/AH2aPtNz/wA/Ev8A32aLhY6aiuZ+03P/AD8S/wDfZo+03P8Az8S/99mi4WOmormftNz/AM/Ev/fZo+03P/PxL/32aLhY6aiuZ+03P/PxL/32a6amAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABWfq//Hmn++P5GtCs/V/+PNP98fyNAGJRRRUjCiiigAooooAKKKKACurrlK6umhMKKKKYBRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAVn6v8A8eaf74/ka0Kz9X/480/3x/I0AYlFFFSMKKKKACiiigAooooAK6uuUrq6aEwooopgFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABVPUYJZ7ZUiXcwcHGcdjVyigDn/AOzrz/nj/wCPD/Gj+zrz/nj/AOPD/GugopWC5z/9nXn/ADx/8eH+NH9nXn/PH/x4f410FFFguc//AGdef88f/Hh/jR/Z15/zx/8AHh/jXQUUWC5z/wDZ15/zx/8AHh/jR/Z15/zx/wDHh/jXQUUWC5z/APZ15/zx/wDHh/jXQUUUwCiiigAooooAKKKKACiiigAooooAKKjnmWCFpXBKr1x1qn/a9t/cl/If40AaFFZ/9r239yX8h/jR/a9t/cl/If40AaFFZ/8Aa9t/cl/If40f2vbf3JfyH+NAGhRWf/a9t/cl/If40f2vbf3JfyH+NAGhRWf/AGvbf3JfyH+NH9r239yX8h/jQBoUVn/2vbf3JfyH+NH9r239yX8h/jQBoUVn/wBr239yX8h/jR/a9t/cl/If40AaFFZ/9r239yX8h/jR/a9t/cl/If40AaFFZ/8Aa9t/cl/If40f2vbf3JfyH+NAGhRWf/a9t/cl/If40f2vbf3JfyH+NAGhRWf/AGvbf3JfyH+NH9r239yX8h/jQBoUVn/2vbf3JfyH+NXIJlnhWVAQrdM9aAJKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigCpqP/IOl/D+Yrn66DUf+QdL+H8xXP0mNBRRRSAKKKKACiitDRtG1DX9UXTNLijkuWjlmxLMkKqkcbSSMXchVARGOSR0oAz6K6keAPE/kzzvBYRW0Pk5uZdUtY4X83zPL2SNIEkz5Mo+UnBRgcEViahpN/pcdnLexKkd9E09u6SLIJEWV4iwKk8b4pB74yOCCQCjRW6/g/xHG1ir6aQb6wl1OD96nz28cbyu/wB7ghI2bacMRjAO5c519pd9pi2pvoPIN3AtzEpYFjG2drFQcrkDIzgkEEcEEgFOiiigAooooAKKKKACiiigAooooAK6DTv+QdF+P8zXP10Gnf8AIOi/H+ZpoGW6KKKYgooooAKKKKACiiigAooooAKKKKACiiigAooooAqaj/yDpfw/mK5+ug1H/kHS/h/MVz9JjQUUUUgCiiigArpvAur6fofiiTUNUWN7b+zdRg8uUOVleWymjjQ7CGAZ3VcgjGc5GMjmaKAPUtI8XaNq3g7VNI1uPQLFY7iw/s+wvEv/ALNHDEL0ybWgLSbvMuc/Oxz5jegxk6vH4f1jw/4XjTxdpdrJpdhLZ3EDwXZbJvrmUMmISCpSVCMsD2ODXB0UWGe12XxH8Ky6rcXtzp9jaxaU1/Hptu8dxIt9BNp01uiS/M2OYrRMLsGHY8YJHm/jS903VfFNxrWl3slxFqQF28UwbfaSN96EkgBgp4VhkFdvQ5A5yiiwBRRRQIKKKKACiiigAooooAKKKKACug07/kHRfj/M1z9dBp3/ACDovx/maaBluiiimIKKKKACiiigAooooAKKKKACiiigAooooAKKKKAKmo/8g6X8P5iufrqJI0mjMci7lPUZqv8A2dZ/88f/AB4/40gOforoP7Os/wDnj/48f8aP7Os/+eP/AI8f8aLDuc/RXQf2dZ/88f8Ax4/40f2dZ/8APH/x4/40WC5z9FdB/Z1n/wA8f/Hj/jR/Z1n/AM8f/Hj/AI0WC5z9FdB/Z1n/AM8f/Hj/AI0f2dZ/88f/AB4/40WC5z9FdB/Z1n/zx/8AHj/jR/Z1n/zx/wDHj/jRYLnP0V0H9nWf/PH/AMeP+NH9nWf/ADx/8eP+NFguc/RXQf2dZ/8APH/x4/40f2dZ/wDPH/x4/wCNFguc/RXQf2dZ/wDPH/x4/wCNH9nWf/PH/wAeP+NFguc/RXQf2dZ/88f/AB4/40f2dZ/88f8Ax4/40WC5z9FdB/Z1n/zx/wDHj/jR/Z1n/wA8f/Hj/jRYLnP10Gnf8g6L8f5mj+zrP/nj/wCPH/GrEcaQxiONdqjoM0CH0UUUwCiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKAP/Z'
ROOT=pathlib.Path('/opt/pelak-qa-20261223')
assert pathlib.Path.cwd()==ROOT and ROOT.is_dir() and not ROOT.is_symlink()
config=json.loads((ROOT/'compose.json').read_text())
assert config['name']==ROOT.name and config['networks']['isolated']['internal'] is True
assert set(config['services'])=={'db','auth','rest','storage','imgproxy'}
def blob(b):return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
def sha(b):return hashlib.sha256(b).hexdigest()
# Minimal independent client pinned to the private loopback gateway.
import urllib.error
class LocalQA:
 ROOT=ROOT; ORIGIN='http://127.0.0.1:19080'
 TEST_PHONES=['+989120000011','+989120000012','+989120000013'];CODE='123456'
 def run(self,cmd,input=None,check=True,timeout=60):
  return subprocess.run(cmd,input=input,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=check,timeout=timeout)
 def compose(self,*args,**kwargs):
  return self.run(['docker','compose','-f',str(ROOT/'compose.json'),'-p',ROOT.name,*args],**kwargs)
 def query(self,sql):
  return self.compose('exec','-T','db','psql','-X','--username=postgres','--dbname=postgres','--no-psqlrc','--set=ON_ERROR_STOP=1','--single-transaction',input=sql.encode()).stdout
 def localreq(self,route,method='GET',token=None,key=None,data=None,typ='application/json'):
  assert route.startswith('/') and not route.startswith('//')
  cfg=json.loads((ROOT/'test-config.json').read_text());key=key or cfg['anon'];token=token or key
  body=data if isinstance(data,bytes) else json.dumps(data).encode() if data is not None else None
  request=urllib.request.Request(self.ORIGIN+route,data=body,headers={'apikey':key,'Authorization':'Bearer '+token,'Content-Type':typ,'Accept':'application/json'},method=method)
  try:
   with urllib.request.urlopen(request,timeout=15) as r:return r.status,r.read(),0
  except urllib.error.HTTPError as e:return e.code,e.read(),0
 def require(self,response,label):
  if not 200<=response[0]<300:raise RuntimeError(label+' HTTP '+str(response[0]))
  return response[1],response[2]
 def obj(self,response,label):return json.loads(self.require(response,label)[0])
q=LocalQA()
assert q.obj(q.localreq('/healthz'),'local QA only')=={'isolated':True}
net=json.loads(q.run(['docker','network','inspect',ROOT.name+'_isolated']).stdout)[0]
assert net['Internal'] is True
ids=q.compose('ps','-q').stdout.decode().split()
assert len(ids)==5
for c in json.loads(q.run(['docker','inspect',*ids]).stdout):
 assert c['Config']['Labels']['com.docker.compose.project']==ROOT.name
 assert set(c['NetworkSettings']['Networks'])=={ROOT.name+'_isolated'}
 for entries in c['NetworkSettings']['Ports'].values():
  if entries:assert all(x['HostIp']=='127.0.0.1' for x in entries)
# Verify that the exact QA auth accounts and test mapping are present, never send real SMS.
authenv=config['services']['auth']['environment']
assert authenv['GOTRUE_HOOK_SEND_SMS_ENABLED']=='false'
assert authenv['GOTRUE_SMS_TEST_OTP']==','.join(x.lstrip('+')+':'+q.CODE for x in q.TEST_PHONES)
def sqlread(sql):
 return q.compose('exec','-T','db','psql','-X','--username=postgres','--dbname=postgres','--no-psqlrc','-At','--set=ON_ERROR_STOP=1','-c',sql).stdout.decode().strip()
assert sorted(str(x).lstrip('+') for x in json.loads(sqlread("select json_agg(phone order by phone) from auth.users")))==sorted(x.lstrip('+') for x in q.TEST_PHONES),'not exact synthetic accounts'
# All production static bytes are already public repo contents; no live data copied.
MAIN='995087ed1b54755a1f845cd85c540e9b1d222551'; PR='460ac725d25d3a9076cc1a4908a57696513fecd3'
def fetch(rev,path,want,maxlen=1500000):
 url='https://raw.githubusercontent.com/sajadgolzar/pelak-marketplace/'+rev+'/'+path
 with urllib.request.urlopen(url,timeout=45) as r:
  assert r.geturl()==url
  data=r.read(maxlen+1)
 assert len(data)<=maxlen and blob(data)==want, 'pinned Git content mismatch'
 return data
stamp=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%d-%H%M%S')+'-'+uuid.uuid4().hex[:6]
backup=ROOT/('plate255-backup-'+stamp);backup.mkdir(mode=0o700)
stage=ROOT/'web'/('plate255-qa-'+stamp);stage.mkdir(mode=0o700)
def put(path,data):
 assert path.is_relative_to(ROOT);fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
 with os.fdopen(fd,'wb') as f:f.write(data)
def report(label):print('PASS '+label,flush=True)
current=fetch(MAIN,'index.html','7d7a7a5dbb3371ba7ee7f94dd9e562cb584a799d')
old=fetch(MAIN,'pelak-admin-plate-editor.js','51d191a17b67d21ef3cdf503f564b08c3258172b')
admin=fetch(MAIN,'pelak-admin-sections.js','ce5525a1659bd767a5549f38ed398ba85fef07d2')
new=fetch(PR,'pelak-admin-plate-editor.js','43f578d0dc5d725e9548b06b2315cd7d63fc3557')
unit=fetch(PR,'tests/admin-plate-editor.test.cjs','f76615449cb9625119edea8feb81141aaf522cf5')
root_index=ROOT/'web/index.html';root_editor=ROOT/'web/pelak-admin-plate-editor.js'
source_before={str(x):sha(x.read_bytes()) for x in (root_index,root_editor)}
files={'current-index.html':current,'current-plate-editor.js':old,'current-admin-sections.js':admin,'qa-original-index.html':root_index.read_bytes(),'qa-original-editor.js':root_editor.read_bytes()}
for k,v in files.items():put(backup/k,v)
archive=backup/'rollback.tar.gz'
with tarfile.open(archive,'x:gz') as t:
 for k in files:t.add(backup/k,arcname=k,recursive=False)
os.chmod(archive,0o600)
with tarfile.open(archive,'r:gz') as t:assert all(t.extractfile(k).read()==v for k,v in files.items())
put(backup/'manifest.json',json.dumps({'main':MAIN,'pr':PR,'files':{k:sha(v) for k,v in files.items()},'archive_sha256':sha(archive.read_bytes())}).encode())
report('rollback archive, exact current static code + private QA original, byte verified')
# Candidate-specific subfolder only; the stable QA root served by port 19080 is unchanged.
text=current.decode()
assert text.count('/pelak-admin-plate-editor.js?v=1')==1 and '/pelak-admin-sections.js?v=9' in text
combined=text.replace('/pelak-admin-plate-editor.js?v=1','/pelak-admin-plate-editor.js?v=2')
assert combined.replace('/pelak-admin-plate-editor.js?v=2','/pelak-admin-plate-editor.js?v=1')==text
cfg=json.loads((ROOT/'test-config.json').read_text())
adapt=combined.replace('https://wzhnkciopeqdbnbknwun.supabase.co',q.ORIGIN).replace('wzhnkciopeqdbnbknwun.supabase.co','127.0.0.1')
adapt=re.sub(r'sb_publishable_[A-Za-z0-9_-]+',cfg['anon'],adapt).replace('https://pelakauto.ir',q.ORIGIN).replace('https://pelakauto.com',q.ORIGIN)
adapt=adapt.replace('/pelak-admin-plate-editor.js?v=2','/'+stage.name+'/pelak-admin-plate-editor.js?v=2').replace('/pelak-admin-sections.js?v=9','/'+stage.name+'/pelak-admin-sections.js?v=9')
assert 'wzhnkciopeqdbnbknwun.supabase.co' not in adapt and 'sb_publishable_' not in adapt
put(stage/'index.html',adapt.encode());put(stage/'pelak-admin-plate-editor.js',new);put(stage/'pelak-admin-sections.js',admin)
for name in ['index.html','pelak-admin-plate-editor.js','pelak-admin-sections.js']:
 assert q.require(q.localreq('/'+stage.name+'/'+name),'private candidate HTTP')[0]==(stage/name).read_bytes()
assert all(sha(pathlib.Path(k).read_bytes())==v for k,v in source_before.items())
report('exact candidate served private loopback, existing counter version preserved, QA root unchanged')
if shutil.which('node'):
 # Run the candidate JS unit tests against exact combined index; tests use relative path.
 (stage/'tests').mkdir();put(stage/'tests/admin-plate-editor.test.cjs',unit)
 # test source reads index and script by cwd, not network; QA-only paths have same v2.
 p=subprocess.run(['node','--test','tests/admin-plate-editor.test.cjs'],cwd=stage,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=60)
 print('NODE exit='+str(p.returncode),flush=True)
 if p.returncode: print(p.stdout.decode(errors='replace')[-1000:]);raise RuntimeError('node tests failed')
else:print('INFO no Node browser runtime on server; exact UI browser QA was run in GitHub CI',flush=True)
def require(resp,label):
 if not 200<=resp[0]<300: raise RuntimeError(label+' HTTP '+str(resp[0]))
 return resp[1]
def rpc(name,data,t):
 return q.localreq('/rest/v1/rpc/'+name,'POST',t,data=data)
def login(phone):
 require(q.localreq('/auth/v1/otp','POST',data={'phone':phone}),'synthetic OTP request')
 data=json.loads(require(q.localreq('/auth/v1/verify','POST',data={'phone':phone,'token':q.CODE,'type':'sms'}),'synthetic OTP verify'))
 assert data['user']['phone_confirmed_at']
 return data['user']['id'],data['access_token']
owner,other,staff=map(login,q.TEST_PHONES)
assert json.loads(require(rpc('pelak_my_admin_role',{},staff[1]),'role'))=='super_admin'
assert json.loads(require(rpc('pelak_my_admin_role',{},other[1]),'ordinary role')) not in ['super_admin','admin','owner','moderator']
report('real isolated Auth, manager and ordinary roles (dummy OTP, no SMS)')
vid=str(uuid.uuid4())
row={'id':vid,'user_id':owner[0],'title':'QA PR255 synthetic plate','make':'Peugeot','model':'207','year':2025,'mileage_km':1000,'price':1000000000,'currency':'IRR','country':'ایران','city':'رشت','description':'Synthetic test only, never production','vehicle_status':'ready','listing_status':'draft','body_condition':'clean','technical_condition':'healthy','seller_phone':q.TEST_PHONES[0],'seller_contact_consent':True}
before=sqlread("select md5(coalesce(string_agg(to_jsonb(l)::text,',' order by id),'')) from public.listings l")
created=[]
def upload(path,data,token):
 assert path.split('/')[1]==vid
 require(q.localreq('/storage/v1/object/car-images/'+path,'POST',token,data=data,typ='image/jpeg'),'upload')
 created.append(path)
def download(path,token):
 return q.localreq('/storage/v1/object/authenticated/car-images/'+path,token=token)
def getrow(token):
 return json.loads(require(q.localreq('/rest/v1/listings?id=eq.'+vid+'&select=id,listing_status,image_paths',token=token),'read fixture'))
def replace(oldpath,newpath,token):
 return rpc('pelak_admin_replace_listing_photo',{'p_listing_id':vid,'p_old_path':oldpath,'p_new_path':newpath},token)
orig1=base64.b64decode(ORIGINAL);orig2=base64.b64decode(SECOND);masked=base64.b64decode(MASKED)
assert orig1!=orig2 and orig1!=masked and all(x.startswith(b'\xff\xd8') and x.endswith(b'\xff\xd9') for x in (orig1,orig2,masked))
# Keep a private local backup of the two test originals before any mutation.
for filename,data in [('fixture-original.jpg',orig1),('fixture-second.jpg',orig2)]:put(backup/filename,data)
p1=owner[0]+'/'+vid+'/'+str(uuid.uuid4())+'.jpg';p2=owner[0]+'/'+vid+'/'+str(uuid.uuid4())+'.jpg'
p3=staff[0]+'/'+vid+'/'+str(uuid.uuid4())+'.jpg';rollback=staff[0]+'/'+vid+'/'+str(uuid.uuid4())+'.jpg'
inserted=False
try:
 require(q.localreq('/rest/v1/listings','POST',owner[1],data=row),'create isolated car fixture');inserted=True
 upload(p1,orig1,owner[1]);upload(p2,orig2,owner[1])
 require(q.localreq('/rest/v1/listings?id=eq.'+vid,'PATCH',owner[1],data={'image_paths':[p1,p2]}),'link originals')
 require(rpc('pelak_submit_draft_for_review',{'p_listing_id':vid},owner[1]),'submit synthetic draft')
 assert getrow(None)==[] and getrow(other[1])==[]
 assert require(download(p1,staff[1]),'manager downloads original')==orig1
 assert require(download(p2,staff[1]),'manager downloads second')==orig2
 assert download(p1,other[1])[0]>=400
 report('real private originals byte-equal, other account denied')
 # Review must be reset when a photo is replaced.
 require(rpc('pelak_admin_approve_listing_photos',{'p_listing_id':vid},staff[1]),'initial synthetic photo review')
 upload(p3,masked,staff[1])
 assert require(download(p3,staff[1]),'verify uploaded masked JPEG')==masked
 assert replace(p1,p3,other[1])[0]>=400
 assert getrow(staff[1])[0]['image_paths']==[p1,p2]
 assert json.loads(require(replace(p1,p3,staff[1]),'actual authorized replacement RPC')) is True
 assert getrow(staff[1])[0]['image_paths']==[p3,p2]
 assert require(download(p3,staff[1]),'replacement roundtrip')==masked
 assert require(download(p2,staff[1]),'unchanged second photo')==orig2
 assert getrow(None)==[]
 report('real manager-only selected photo replacement RPC, order and second photo preserved')
 result=rpc('admin_change_listing_status',{'p_listing_id':vid,'p_new_status':'published'},staff[1])
 assert result[0]>=400 and getrow(staff[1])[0]['listing_status']=='draft','REVIEW_GATE_MISSING'
 report('replacement invalidated photo review; no premature publication')
 # Actual reversible path: restore the verified original bytes through the same existing RPC.
 upload(rollback,(backup/'fixture-original.jpg').read_bytes(),staff[1])
 assert require(download(rollback,staff[1]),'verify rollback bytes')==orig1
 assert json.loads(require(replace(p3,rollback,staff[1]),'rollback existing RPC')) is True
 assert getrow(staff[1])[0]['image_paths']==[rollback,p2]
 assert require(download(rollback,staff[1]),'verify restored original')==orig1
 assert getrow(None)==[]
 report('real rollback to exact original bytes; draft never public')
finally:
 # Only remove the unique synthetic listing and the exact objects created in this attempt.
 if inserted:
  q.query("delete from public.listings where id='"+vid+"' and user_id='"+owner[0]+"' and title='QA PR255 synthetic plate';")
 for x in created:
  assert x.split('/')[1]==vid
  res=q.localreq('/storage/v1/object/car-images/'+x,'DELETE',cfg['service'],key=cfg['service'])
  if res[0] not in (200,204,404):print('WARN synthetic cleanup HTTP '+str(res[0]),flush=True)
 assert sqlread("select md5(coalesce(string_agg(to_jsonb(l)::text,',' order by id),'')) from public.listings l")==before
 assert all(sha(pathlib.Path(k).read_bytes())==v for k,v in source_before.items())
 print('SOURCE_QA_UNCHANGED=true; existing users and listings preserved',flush=True)
print('PLATE255_QA_BACKEND_PASS; NO_PRODUCTION_WRITES; NO_SMS',flush=True)
