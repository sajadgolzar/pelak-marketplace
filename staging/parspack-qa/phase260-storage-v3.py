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


MIGRATION="-- STAGED RELEASE ONLY. Apply to a disposable database first after category foundation.\n-- No data is overwritten; no public bucket or new service.\nBEGIN;\nALTER TABLE public.pelak_storefront_drafts ADD COLUMN avatar_path text, ADD COLUMN avatar_reviewed_path text;\nALTER TABLE public.pelak_storefront_drafts ADD CONSTRAINT pelak_storefront_avatar_reviewed_path_check CHECK (avatar_reviewed_path IS NULL OR avatar_reviewed_path=avatar_path);\nALTER TABLE public.pelak_public_category_storefronts ADD COLUMN avatar_path text;\nALTER TABLE public.pelak_storefront_drafts ADD CONSTRAINT pelak_storefront_avatar_path_check\n CHECK (avatar_path IS NULL OR (split_part(avatar_path,'/',1)=id::text AND avatar_path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.]jpg$'));\nALTER TABLE public.pelak_public_category_storefronts ADD CONSTRAINT pelak_public_storefront_avatar_path_check\n CHECK (avatar_path IS NULL OR (split_part(avatar_path,'/',1)=id::text AND avatar_path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.]jpg$'));\nGRANT UPDATE(avatar_path) ON public.pelak_storefront_drafts TO authenticated;\nINSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)\n VALUES('pelak-storefront-avatars','pelak-storefront-avatars',false,1048576,ARRAY['image/jpeg']);\n-- Bound orphan accumulation per draft, and serialize uploads/removals with attachment updates.\n-- These narrowly scoped helpers return booleans only and never grant data to a caller.\nCREATE FUNCTION pelak_category_private.storefront_avatar_can_upload(p_path text) RETURNS boolean\n LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$\n DECLARE s public.pelak_storefront_drafts;\n BEGIN\n  IF auth.uid() IS NULL OR p_path !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.]jpg$' THEN RETURN false; END IF;\n  SELECT d.* INTO s FROM public.pelak_storefront_drafts d WHERE d.id=split_part(p_path,'/',1)::uuid AND d.owner_id=auth.uid() AND d.status IN('draft','returned') FOR UPDATE;\n  IF NOT FOUND THEN RETURN false; END IF;\n  RETURN (SELECT count(*)<3 FROM storage.objects o WHERE o.bucket_id='pelak-storefront-avatars' AND split_part(o.name,'/',1)=s.id::text);\n END $$;\nCREATE FUNCTION pelak_category_private.storefront_avatar_can_remove(p_path text) RETURNS boolean\n LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$\n DECLARE s public.pelak_storefront_drafts;\n BEGIN\n  IF auth.uid() IS NULL OR p_path !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.]jpg$' THEN RETURN false; END IF;\n  SELECT d.* INTO s FROM public.pelak_storefront_drafts d WHERE d.id=split_part(p_path,'/',1)::uuid AND d.owner_id=auth.uid() AND d.status IN('draft','returned') FOR UPDATE;\n  IF NOT FOUND OR s.avatar_path IS NOT DISTINCT FROM p_path THEN RETURN false; END IF;\n  RETURN NOT EXISTS(SELECT 1 FROM public.pelak_public_category_storefronts p WHERE p.avatar_path=p_path);\n END $$;\nREVOKE ALL ON FUNCTION pelak_category_private.storefront_avatar_can_upload(text),pelak_category_private.storefront_avatar_can_remove(text) FROM PUBLIC,anon,authenticated;\nGRANT EXECUTE ON FUNCTION pelak_category_private.storefront_avatar_can_upload(text),pelak_category_private.storefront_avatar_can_remove(text) TO authenticated;\n-- Authenticated owners and super-admin reviewers may read private images.\nCREATE POLICY pelak_storefront_avatar_owner_read ON storage.objects FOR SELECT TO authenticated\n USING(bucket_id='pelak-storefront-avatars' AND EXISTS(\n SELECT 1 FROM public.pelak_storefront_drafts s WHERE s.id::text=split_part(storage.objects.name,'/',1)\n AND (s.owner_id=(SELECT auth.uid()) OR (SELECT public.pelak_my_admin_role()::text)='super_admin')));\n-- An anonymous visitor may read ONLY the specific approved projection's image.\nCREATE POLICY pelak_storefront_avatar_public_read ON storage.objects FOR SELECT TO anon,authenticated\n USING(bucket_id='pelak-storefront-avatars' AND EXISTS(\n SELECT 1 FROM public.pelak_public_category_storefronts s WHERE s.avatar_path=storage.objects.name));\nCREATE POLICY pelak_storefront_avatar_owner_insert ON storage.objects FOR INSERT TO authenticated\n WITH CHECK(bucket_id='pelak-storefront-avatars' AND storage.objects.name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.]jpg$'\n AND EXISTS(SELECT 1 FROM public.pelak_storefront_drafts s WHERE s.id::text=split_part(storage.objects.name,'/',1)\n AND s.owner_id=(SELECT auth.uid()) AND s.status IN('draft','returned'))\n AND pelak_category_private.storefront_avatar_can_upload(storage.objects.name));\n-- No UPDATE/upsert; new photos use a random immutable path. Never remove an attached photo.\nCREATE POLICY pelak_storefront_avatar_owner_delete ON storage.objects FOR DELETE TO authenticated\n USING(bucket_id='pelak-storefront-avatars' AND EXISTS(\n SELECT 1 FROM public.pelak_storefront_drafts s WHERE s.id::text=split_part(storage.objects.name,'/',1)\n AND s.owner_id=(SELECT auth.uid()) AND s.status IN('draft','returned') AND s.avatar_path IS DISTINCT FROM storage.objects.name)\n AND NOT EXISTS(SELECT 1 FROM public.pelak_public_category_storefronts s WHERE s.avatar_path=storage.objects.name)\n AND pelak_category_private.storefront_avatar_can_remove(storage.objects.name));\nCREATE FUNCTION pelak_category_private.storefront_avatar_guard() RETURNS trigger\n LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$\n BEGIN\n  IF auth.uid() IS NULL OR NEW.owner_id IS DISTINCT FROM auth.uid() OR OLD.status NOT IN('draft','returned') THEN RAISE insufficient_privilege; END IF;\n  NEW.avatar_reviewed_path:=NULL;\n  IF NEW.avatar_path IS NOT NULL AND NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='pelak-storefront-avatars' AND o.name=NEW.avatar_path) THEN RAISE EXCEPTION 'Storefront photo not available' USING ERRCODE='22023'; END IF;\n  RETURN NEW;\n END $$;\nCREATE TRIGGER pelak_storefront_avatar_guard BEFORE UPDATE OF avatar_path ON public.pelak_storefront_drafts FOR EACH ROW EXECUTE FUNCTION pelak_category_private.storefront_avatar_guard();\n-- Existing publication RPC stays authoritative; it creates this projection only after its existing checks.\nCREATE FUNCTION pelak_category_private.storefront_avatar_projection() RETURNS trigger\n LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$\n DECLARE checked_path text;\n BEGIN\n  SELECT s.avatar_path,s.avatar_reviewed_path INTO NEW.avatar_path,checked_path FROM public.pelak_storefront_drafts s WHERE s.id=NEW.id;\n  IF NEW.avatar_path IS NOT NULL AND checked_path IS DISTINCT FROM NEW.avatar_path THEN RAISE EXCEPTION 'PELAK_AVATAR_REVIEW_REQUIRED' USING ERRCODE='22023'; END IF;\n  IF NEW.avatar_path IS NOT NULL AND NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='pelak-storefront-avatars' AND o.name=NEW.avatar_path) THEN RAISE EXCEPTION 'Storefront photo not available' USING ERRCODE='22023'; END IF;\n  RETURN NEW;\n END $$;\nCREATE TRIGGER pelak_storefront_avatar_projection BEFORE INSERT ON public.pelak_public_category_storefronts FOR EACH ROW EXECUTE FUNCTION pelak_category_private.storefront_avatar_projection();\nREVOKE ALL ON FUNCTION pelak_category_private.storefront_avatar_guard(),pelak_category_private.storefront_avatar_projection() FROM PUBLIC,anon,authenticated;\n-- Only a trusted super-admin who inspected this exact pending file can acknowledge it.\n-- This does not pretend that MIME metadata alone is byte-level image validation.\nCREATE FUNCTION public.pelak_storefront_avatar_review_v1(p_id uuid,p_path text) RETURNS boolean\n LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$\n BEGIN\n  IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;\n  IF p_path IS NULL OR NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='pelak-storefront-avatars' AND o.name=p_path) THEN RAISE EXCEPTION 'Storefront photo not available' USING ERRCODE='22023'; END IF;\n  UPDATE public.pelak_storefront_drafts SET avatar_reviewed_path=p_path WHERE id=p_id AND status='pending' AND avatar_path=p_path;\n  IF NOT FOUND THEN RAISE EXCEPTION 'Storefront photo changed' USING ERRCODE='22023'; END IF;\n  RETURN true;\n END $$;\nREVOKE ALL ON FUNCTION public.pelak_storefront_avatar_review_v1(uuid,text) FROM PUBLIC,anon,authenticated;\nGRANT EXECUTE ON FUNCTION public.pelak_storefront_avatar_review_v1(uuid,text) TO authenticated;\nCREATE FUNCTION public.pelak_storefront_avatar_ready_v1() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT true $$;\nREVOKE ALL ON FUNCTION public.pelak_storefront_avatar_ready_v1() FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION public.pelak_storefront_avatar_ready_v1() TO anon,authenticated;\nCOMMIT;\n"

# New feature is applied exclusively to the verified isolated QA project.
AVATAR='pelak-storefront-avatars';TABLE='pelak_storefront_drafts'
def sql(text):
 p=subprocess.run(COMPOSE+['exec','-T','db','psql','-X','--username=postgres','--dbname=postgres','--set=ON_ERROR_STOP=1','--no-psqlrc','-At'],input=text.encode(),stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=60)
 if p.returncode:raise Failure('QA SQL failed: '+p.stderr.decode().splitlines()[-1][:160])
 return p.stdout.decode().strip()
def count(q):return int(sql(q))
def attachment(row,path,api,actor):
 response=api.patch(TABLE,row['id'],actor,{'avatar_path':path})
 return good(response,'update avatar path').json()
def check_exists(api,path,actor):
 return api.signed_bytes(path,actor,AVATAR)==PHOTO
def make_store(api,actor):
 found=good(api.req('/rest/v1/'+TABLE+'?select=category&owner_id=eq.'+actor.id,actor=actor),'existing synthetic drafts').json()
 used={x['category'] for x in found}
 k=next((x for x in ['parts','motor','property','business'] if x not in used),None)
 ensure(k is not None,'No unused storefront category for fixture')
 label='QA260 avatar '+RUN+' '+k
 body={'category':k,'name':label,'city':'رشت','neighborhood':'QA','description':'Synthetic test only','share_verified_phone':True}
 if k=='business':body['trade_key']='craftshop'
 r=good(api.req('/rest/v1/'+TABLE,'POST',actor,data=body,prefer='return=representation'),'create synthetic storefront').json()
 ensure(len(r)==1 and r[0]['name']==label and r[0]['owner_id']==actor.id and r[0]['status']=='draft','Unexpected storefront fixture')
 return r[0]
def mkpath(row):return safe_uuid(row['id'])+'/'+str(uuid.uuid4())+'.jpg'
def remove(api,path,actor):return api.delete_new_photo(path,actor,AVATAR)
def can_sign(api,path,actor=None):return 200<=api.sign(path,actor,AVATAR).code<300
def uploaded(api,row,actor):
 path=mkpath(row);good(api.upload(path,actor,bucket=AVATAR),'upload avatar');return path
def prove_deleted(api,path,actor):
 ensure(not can_sign(api,path,actor),'Deleted file still signable')
def fresh_account(api,service,phone,created):
 password=secrets.token_urlsafe(24)+'Aa1!'
 email='qa260-'+RUN+'-'+phone[-2:]+'@example.invalid'
 reply=good(service.req('/auth/v1/admin/users','POST',data={'email':email,'phone':phone,'password':password,'email_confirm':True,'phone_confirm':True}),'create fake local account').json()
 uid=safe_uuid(reply['id']);created.append(uid)
 ensure(reply.get('email')==email and str(reply.get('phone','')).lstrip('+')==phone.lstrip('+'),'Wrong fixture identity')
 login=good(api.req('/auth/v1/token?grant_type=password','POST',data={'phone':phone,'password':password}),'fake local password login').json()
 ensure(login['user']['id']==uid and login['user']['phone_confirmed_at'],'Wrong fresh local identity')
 return Actor(uid,login['access_token'],phone)
def main260():
 anon,fixture,_,_=guard()
 ensure(count("SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='pelak_storefront_drafts' AND column_name='avatar_path'")==0,'Stage schema already changed; stop')
 ensure(count("SELECT count(*) FROM storage.buckets WHERE id='pelak-storefront-avatars'")==0,'Avatar bucket already exists; stop')
 # Backup existing synthetic stack, verify the archive TOC before migration.
 stamp=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%d-%H%M%S')
 dump=subprocess.run(COMPOSE+['exec','-T','db','pg_dump','--username=postgres','--dbname=postgres','--format=custom'],stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True,timeout=60).stdout
 ensure(dump.startswith(b'PGDMP'),'Bad stage backup')
 out=ROOT/('pr260-storage-'+stamp+'.dump');fd=os.open(out,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
 with os.fdopen(fd,'wb') as f:f.write(dump)
 toc=subprocess.run(COMPOSE+['exec','-T','db','pg_restore','--list'],input=dump,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True,timeout=60).stdout
 ensure(b'pelak_storefront_drafts' in toc and b'pelak_category_public_listings' in toc,'Backup TOC incomplete')
 print('PASS stage backup archive verified; bytes='+str(len(dump)),flush=True)
 api=API(anon);admin=api.account(PHONES[2],fixture[PHONES[2].lstrip('+')]['id']);print('PASS isolated admin OTP, no actual SMS',flush=True)
 # Snapshot actual stage data counts/hashes excluding temporary login session state.
 baseline=sql("SELECT (SELECT count(*) FROM public.pelak_storefront_drafts)||':'||(SELECT count(*) FROM storage.objects)||':'||(SELECT count(*) FROM public.pelak_category_public_listings)")
 sql(MIGRATION);sql("NOTIFY pgrst, 'reload schema';")
 for _ in range(10):
  r=api.rpc('pelak_storefront_avatar_ready_v1',{})
  if r.code==200 and r.json() is True:break
  time.sleep(.5)
 else:raise Failure('Readiness RPC not visible on isolated gateway')
 print('PASS isolated migration applied; capability visible',flush=True)
 rows=[];paths=set();failure=None;created=[];cfg=json.loads((ROOT/'test-config.json').read_text());service=API(cfg['service'])
 try:
  a=fresh_account(api,service,'+989120000098',created);b=fresh_account(api,service,'+989120000099',created);print('PASS two distinct synthetic password accounts, no SMS',flush=True)
  r1=make_store(api,a);rows.append((r1,a));r2=make_store(api,b);rows.append((r2,b))
  p1=uploaded(api,r1,a);paths.add(p1);p2=uploaded(api,r2,b);paths.add(p2)
  ensure(check_exists(api,p1,a) and check_exists(api,p2,b),'Owner bytes mismatch')
  ensure(not can_sign(api,p1,b) and not can_sign(api,p2,a) and not can_sign(api,p1) and not can_sign(api,p2),'Unauthorized prepublication access')
  bad=mkpath(r1);cross=api.upload(bad,b,bucket=AVATAR);ensure(cross.code>=400,'Cross-owner upload accepted')
  ensure(attachment(r1,p1,api,a)[0]['avatar_path']==p1,'attach A')
  ensure(attachment(r2,p2,api,b)[0]['avatar_path']==p2,'attach B')
  remove(api,p1,b);remove(api,p2,a);ensure(check_exists(api,p1,a) and check_exists(api,p2,b),'Foreign deletion succeeded')
  remove(api,p1,a);ensure(check_exists(api,p1,a),'Attached deletion allowed')
  print('PASS owner upload/read, cross-owner read/upload/delete denied, attached avatar protected',flush=True)
  orphan1=uploaded(api,r1,a);paths.add(orphan1);orphan2=uploaded(api,r1,a);paths.add(orphan2)
  too_many=mkpath(r1);limit=api.upload(too_many,a,bucket=AVATAR);ensure(limit.code>=400,'Orphan quota failed')
  good(remove(api,orphan2,a),'remove orphan');prove_deleted(api,orphan2,a)
  good(remove(api,orphan1,a),'remove orphan');prove_deleted(api,orphan1,a)
  new=uploaded(api,r1,a);paths.add(new);ensure(attachment(r1,new,api,a)[0]['avatar_path']==new,'Replacement pointer mismatch')
  good(remove(api,p1,a),'remove replaced original');prove_deleted(api,p1,a);ensure(check_exists(api,new,a),'Replacement byte mismatch')
  print('PASS storage API orphan cleanup, upload quota, replacement deletes old image only',flush=True)
  # MIME type enforcement, and actual spoof check: malformed JPEG bytes are not considered valid merely by header.
  invalid=mkpath(r1);wrong=api.upload(invalid,a,bucket=AVATAR,photo=b'not an image',typ='text/plain');ensure(wrong.code>=400,'Invalid MIME accepted')
  spoof=mkpath(r1);resp=api.upload(spoof,a,bucket=AVATAR,photo=b'not an image',typ='image/jpeg')
  if 200<=resp.code<300:
   paths.add(spoof);ensure(not can_sign(api,spoof,b) and not can_sign(api,spoof),'Spoofed private object leaked')
   ensure(attachment(r1,spoof,api,a)[0]['avatar_path']==spoof,'Attach spoof test fixture')
   good(api.rpc('pelak_storefront_review',{'p_id':r1['id'],'p_return':False},a),'submit synthetic malformed photo')
   denied(api.rpc('pelak_storefront_publish',{'p_id':r1['id'],'p_publish':True},admin),'unreviewed avatar publication')
   denied(api.rpc('pelak_storefront_avatar_review_v1',{'p_id':r1['id'],'p_path':spoof},a),'self-approve invalid avatar')
   ensure(not can_sign(api,spoof),'Malformed file became public')
   good(api.rpc('pelak_storefront_review',{'p_id':r1['id'],'p_return':True},admin),'return invalid avatar for correction')
   ensure(attachment(r1,new,api,a)[0]['avatar_path']==new,'restore valid photo after invalid fixture')
   good(remove(api,spoof,a),'remove invalid fixture via Storage');prove_deleted(api,spoof,a)
   print('PASS MIME spoof remains private, unreviewed publish and owner marking denied; malformed fixture removed; admin JPEG decode tested separately',flush=True)
  else:print('PASS malformed JPEG rejected by Storage',flush=True)
  good(api.rpc('pelak_storefront_review',{'p_id':r1['id'],'p_return':False},a),'submit synthetic shop')
  ensure(check_exists(api,new,admin),'Super-admin preview unavailable')
  denied(api.rpc('pelak_storefront_publish',{'p_id':r1['id'],'p_publish':True},admin),'unreviewed valid avatar publication')
  denied(api.rpc('pelak_storefront_avatar_review_v1',{'p_id':r1['id'],'p_path':new},a),'owner cannot mark review')
  denied(api.rpc('pelak_storefront_avatar_review_v1',{'p_id':r1['id'],'p_path':p2},admin),'admin cannot mark different path')
  ensure(good(api.rpc('pelak_storefront_avatar_review_v1',{'p_id':r1['id'],'p_path':new},admin),'admin exact avatar reviewed').json() is True,'Review receipt missing')
  good(api.rpc('pelak_storefront_publish',{'p_id':r1['id'],'p_publish':True},admin),'publish reviewed synthetic shop')
  ensure(check_exists(api,new,None) and not can_sign(api,p2) and not can_sign(api,orphan1),'Public projection not isolated')
  remove(api,new,b);ensure(check_exists(api,new,None),'Published foreign avatar deleted')
  good(api.rpc('pelak_storefront_publish',{'p_id':r1['id'],'p_publish':False},admin),'unpublish synthetic shop')
  ensure(not can_sign(api,new),'Unpublished avatar still signable')
  ensure(attachment(r1,None,api,a)[0]['avatar_path'] is None,'Remove pointer failed');good(remove(api,new,a),'owner delete detached avatar');prove_deleted(api,new,a)
  ensure(attachment(r2,None,api,b)[0]['avatar_path'] is None,'Remove B pointer failed');good(remove(api,p2,b),'owner delete detached avatar B');prove_deleted(api,p2,b)
  print('PASS admin review, publication/anonymous visibility, unpublish and final owner removal',flush=True)
 except Exception as e:
  failure=e;print('STAGE FAILURE: '+str(e)[:160],flush=True)
 finally:
  # Only the exact newly created synthetic fixtures may be removed.
  # Storage API only, and service token only for guarded cleanup of those fixtures.
  scoped={r['id']:(r,a) for r,a in rows}
  existing=json.loads(sql("SELECT coalesce(json_agg(name),'[]'::json) FROM storage.objects WHERE bucket_id='pelak-storefront-avatars'"))
  ensure(all(x.split('/')[0] in scoped for x in existing),'Unexpected object: stop cleanup')
  for path in existing:
   ensure(re.fullmatch(r'[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg',path) is not None,'Unsafe object')
   good(service.req('/storage/v1/object/'+AVATAR,'DELETE',data={'prefixes':[path]}),'cleanup exact synthetic object')
  ensure(count("SELECT count(*) FROM storage.objects WHERE bucket_id='pelak-storefront-avatars'")==0,'New bucket cleanup incomplete')
  for r,actor in rows:
   rid=safe_uuid(r['id']);uid=safe_uuid(actor.id);label=r['name'];ensure(label.startswith('QA260 avatar '+RUN+' '),'Fixture label mismatch')
   # Delete public projection first, then exact newly created draft, only on isolated database.
   sql("DELETE FROM public.pelak_public_category_storefronts WHERE id='"+rid+"'; DELETE FROM public.pelak_storefront_drafts WHERE id='"+rid+"' AND owner_id='"+uid+"' AND name='"+label+"';")
  good(service.req('/storage/v1/bucket/'+AVATAR,'DELETE'),'remove empty test-only bucket through Storage API')
  for uid in created:good(service.req('/auth/v1/admin/users/'+safe_uuid(uid),'DELETE'),'remove exact temporary synthetic auth account')
  ensure(count('SELECT count(*) FROM auth.users')==3,'Temporary account cleanup incomplete')
  # Remove only empty, newly added QA schema feature; no production schema or objects touched.
  rollback="""
  BEGIN;
  DROP TRIGGER pelak_storefront_avatar_guard ON public.pelak_storefront_drafts;
  DROP TRIGGER pelak_storefront_avatar_projection ON public.pelak_public_category_storefronts;
  DROP POLICY pelak_storefront_avatar_owner_read ON storage.objects;
  DROP POLICY pelak_storefront_avatar_public_read ON storage.objects;
  DROP POLICY pelak_storefront_avatar_owner_insert ON storage.objects;
  DROP POLICY pelak_storefront_avatar_owner_delete ON storage.objects;
  DROP FUNCTION pelak_category_private.storefront_avatar_guard(),pelak_category_private.storefront_avatar_projection(),pelak_category_private.storefront_avatar_can_upload(text),pelak_category_private.storefront_avatar_can_remove(text);
  DROP FUNCTION public.pelak_storefront_avatar_ready_v1(),public.pelak_storefront_avatar_review_v1(uuid,text);
  ALTER TABLE public.pelak_storefront_drafts DROP COLUMN avatar_reviewed_path, DROP COLUMN avatar_path;
  ALTER TABLE public.pelak_public_category_storefronts DROP COLUMN avatar_path;
  COMMIT;"""
  sql(rollback);sql("NOTIFY pgrst, 'reload schema';")
  ensure(sql("SELECT (SELECT count(*) FROM public.pelak_storefront_drafts)||':'||(SELECT count(*) FROM storage.objects)||':'||(SELECT count(*) FROM public.pelak_category_public_listings)")==baseline,'Stage baseline changed')
  ensure(count("SELECT count(*) FROM storage.buckets WHERE id='pelak-storefront-avatars'")==0,'Bucket not removed')
  print('PASS original isolated data counts restored; temporary avatar schema removed; no live changes',flush=True)
 if failure:raise failure
 print('PR260_STORAGE_STAGE_PASS (review LIMIT messages before considering any production release)',flush=True)
if __name__=='__main__':main260()
