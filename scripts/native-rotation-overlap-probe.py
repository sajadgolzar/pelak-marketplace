"""Isolated exact Envoy image QA. Requires root on an authorized private synthetic QA host.
No production config, containers, ports, secrets, databases, or data."""
import base64, concurrent.futures, hashlib, hmac, http.client, json, os, pathlib, secrets, socket, socketserver, subprocess, tempfile, threading, time
from http.server import BaseHTTPRequestHandler
assert os.environ.get('PELAK_SYNTHETIC_QA')=='YES' and os.getuid()==0
IMAGE='pelak-local/envoy:1.39.6'
subprocess.run(['docker','image','inspect',IMAGE],stdout=subprocess.DEVNULL,check=True)
NAME='pelak-upload-time-qa-'+secrets.token_hex(6)
UID=65534; SIZE=233685; BODY=b'Q'*SIZE
enc=lambda x:base64.urlsafe_b64encode(x).rstrip(b'=').decode()
key=secrets.token_bytes(32)
head=enc(b'{"alg":"HS256","typ":"JWT","kid":"qa"}')
pay=enc(json.dumps({'iss':'qa.synthetic','role':'authenticated','sub':'synthetic','exp':int(time.time())+300}).encode())
PREVIOUS_EXPIRES=int(time.time())+50
anonpay=enc(json.dumps({'iss':'qa.synthetic','role':'anon','exp':PREVIOUS_EXPIRES}).encode())
ANON=head+'.'+anonpay+'.'+enc(hmac.new(key,(head+'.'+anonpay).encode(),hashlib.sha256).digest())
newpay=enc(json.dumps({'iss':'qa.synthetic','role':'anon','exp':int(time.time())+600}).encode())
NEW=head+'.'+newpay+'.'+enc(hmac.new(key,(head+'.'+newpay).encode(),hashlib.sha256).digest())
assert ANON!=NEW
TOKEN=head+'.'+pay+'.'+enc(hmac.new(key,(head+'.'+pay).encode(),hashlib.sha256).digest())
PREFIX='/storage/v1/object/pelak-category-photos/'
PATH=PREFIX+'00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000003.jpg'
seen=[]
UUID=r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
EXACT=r'^/storage/v1/object/pelak-category-photos/[a-f0-9-]+/[a-f0-9-]+[.]jpg$'
class Up(BaseHTTPRequestHandler):
 def log_message(self,*a):pass
 def answer(self):
  data=self.rfile.read(int(self.headers.get('Content-Length','0')))
  seen.append((self.command,self.path,len(data),hashlib.sha256(data).hexdigest(),self.headers.get('X-Forwarded-For'),self.headers.get('X-Request-ID'),self.headers.get('X-Forwarded-Proto'),self.headers.get('apikey'),self.headers.get('Authorization')==('Bearer '+TOKEN),self.headers.get('X-Upsert'),self.headers.get('Content-Type')))
  try:
   self.send_response(200);self.send_header('Content-Length','2');self.end_headers();self.wfile.write(b'OK')
  except (BrokenPipeError,ConnectionResetError): pass
 do_GET=do_POST=answer
class Unix(http.client.HTTPConnection):
 def __init__(self,p):super().__init__('localhost',timeout=150);self.p=p
 def connect(self):self.sock=socket.socket(socket.AF_UNIX,socket.SOCK_STREAM);self.sock.settimeout(150);self.sock.connect(str(self.p))
def filt(name,typ,body):return {'name':name,'typed_config':{'@type':'type.googleapis.com/'+typ,**body}}
router=filt('envoy.filters.http.router','envoy.extensions.filters.http.router.v3.Router',{})
jwt=filt('envoy.filters.http.jwt_authn','envoy.extensions.filters.http.jwt_authn.v3.JwtAuthentication',{
 'providers':{'synthetic':{'issuer':'qa.synthetic','local_jwks':{'inline_string':json.dumps({'keys':[{'kty':'oct','alg':'HS256','kid':'qa','k':enc(key)}]})},'forward':True,'payload_in_metadata':'verified'}},
 'rules':[{'match':{'prefix':'/'},'requires':{'provider_name':'synthetic'}}]})
# Independently enforce canonical exact scope and verified authenticated role before proxy.
overlap=filt('envoy.filters.http.lua','envoy.extensions.filters.http.lua.v3.Lua',{'default_source_code':{'inline_string':"""
local anon=__NEW_TOKEN__
local previous_anon=__OLD_TOKEN__
local previous_expires=__PREVIOUS_EXPIRES__
local function allowed_anon(k) return k==anon or (os.time()<previous_expires and k==previous_anon) end
function envoy_on_request(h)
 local x=h:headers();local k=x:get("apikey");local b=x:get("authorization");
 local role=h:streamInfo():dynamicMetadata():get("envoy.filters.http.jwt_authn");local v=role and role["verified"]
 if not k or not allowed_anon(k) or not v or (v.role=="anon" and b~=("Bearer "..anon) and not (os.time()<previous_expires and b==("Bearer "..previous_anon))) then h:respond({[":status"]="401"},"key denied");return end
end
""".replace('__OLD_TOKEN__',json.dumps(ANON)).replace('__NEW_TOKEN__',json.dumps(NEW)).replace('__PREVIOUS_EXPIRES__',str(PREVIOUS_EXPIRES))}})
guard=filt('envoy.filters.http.lua','envoy.extensions.filters.http.lua.v3.Lua',{'default_source_code':{'inline_string':'''
function envoy_on_request(h)
 local x=h:headers()
 local p=x:get(":path") or ""
 local a,b=p:match("^/storage/v1/object/pelak%-category%-photos/([a-f0-9%-]+)/([a-f0-9%-]+)%.jpg$")
 local function uuid(s) if not s or #s~=36 then return false end;local a,b,c,d,e=s:match("^([a-f0-9]+)%-([a-f0-9]+)%-([a-f0-9]+)%-([a-f0-9]+)%-([a-f0-9]+)$");return a and #a==8 and #b==4 and #c==4 and #d==4 and #e==12 end
 local len=x:get('content-length')
 if not len or not len:match('^[0-9]+$') or tonumber(len)>5242880 then h:respond({[":status"]="413"},"size");return end
 local role=h:streamInfo():dynamicMetadata():get("envoy.filters.http.jwt_authn")
 local vr=role and role["verified"]
 if x:get(":method")~="POST" or not uuid(a) or not uuid(b) or not vr or vr.role~="authenticated" then
 h:respond({[":status"]="403"},"denied");return end
end'''}})
def cluster(name,path):return {'name':name,'type':'STATIC','connect_timeout':'1s','load_assignment':{'cluster_name':name,'endpoints':[{'lb_endpoints':[{'endpoint':{'address':{'pipe':{'path':path}}}}]}]}}
def listen(name,upload):
 r=[{'match':{'prefix':PREFIX,'headers':[{'name':':method','string_match':{'exact':'POST'}}]},'route':{'cluster':'echo','prefix_rewrite':'/upload/','timeout':'12s'}},{'match':{'prefix':'/'},'direct_response':{'status':404}}] if upload else [{'match':{'prefix':'/rest/v1/rpc/pelak_metrics_v3_'},'direct_response':{'status':403}},{'match':{'prefix':'/storage/v1/'},'route':{'cluster':'echo','prefix_rewrite':'/','timeout':'12s'}},{'match':{'prefix':'/'},'route':{'cluster':'echo','timeout':'12s'}}]
 return {'name':name,'address':{'pipe':{'path':'/qa/'+name+'.sock','mode':384}},'filter_chains':[{'filters':[filt('envoy.filters.network.http_connection_manager','envoy.extensions.filters.network.http_connection_manager.v3.HttpConnectionManager',{
  'stat_prefix':name,'skip_xff_append':True,'use_remote_address':False,'generate_request_id':False,'preserve_external_request_id':True,'normalize_path':True,'merge_slashes':False,'path_with_escaped_slashes_action':'REJECT_REQUEST','request_timeout':'120s' if upload else '30s','stream_idle_timeout':'30s','request_headers_timeout':'10s',
  'route_config':{'name':name,'virtual_hosts':[{'name':'v','domains':['*'],'routes':r}]},'http_filters':([jwt,overlap,guard,router] if upload else [jwt,overlap,router])})]}]}
def front():
 return {'name':'front','address':{'pipe':{'path':'/qa/front.sock','mode':384}},'filter_chains':[{'filters':[filt('envoy.filters.network.http_connection_manager','envoy.extensions.filters.network.http_connection_manager.v3.HttpConnectionManager',{
 'stat_prefix':'front','skip_xff_append':True,'use_remote_address':False,'generate_request_id':False,'preserve_external_request_id':True,'normalize_path':False,'merge_slashes':False,'path_with_escaped_slashes_action':'KEEP_UNCHANGED','request_timeout':'120s','stream_idle_timeout':'30s','request_headers_timeout':'10s',
 'route_config':{'name':'front','virtual_hosts':[{'name':'front','domains':['*'],'routes':[{'match':{'prefix':'/','headers':[{'name':':method','string_match':{'exact':'POST'}},{'name':':path','string_match':{'safe_regex':{'regex':EXACT}}}]},'route':{'cluster':'upload','timeout':'30s'}},{'match':{'prefix':'/'},'route':{'cluster':'normal','timeout':'30s'}}]}]},
 'http_filters':[filt('envoy.filters.http.router','envoy.extensions.filters.http.router.v3.Router',{'suppress_envoy_headers':True})]})]}]}
with tempfile.TemporaryDirectory(prefix='pelak-upload-time-qa-') as t:
 d=pathlib.Path(t);os.chown(d,UID,UID);os.chmod(d,0o700)
 upstream=d/'echo.sock';srv=socketserver.ThreadingUnixStreamServer(str(upstream),Up);srv.daemon_threads=True;os.chown(upstream,UID,UID);os.chmod(upstream,0o600);threading.Thread(target=srv.serve_forever,daemon=True).start()
 cfg={'static_resources':{'listeners':[listen('normal',False),listen('upload',True),front()],'clusters':[cluster('echo','/qa/echo.sock'),cluster('normal','/qa/normal.sock'),cluster('upload','/qa/upload.sock')]}}
 f=d/'stage.json';f.write_text(json.dumps(cfg));os.chown(f,UID,UID);os.chmod(f,0o600)
 opts=['--pull','never','--network','none','--cap-drop','ALL','--security-opt','no-new-privileges','--memory','160m','--cpus','.20','--pids-limit','80','--user',f'{UID}:{UID}','--mount',f'type=bind,src={d},dst=/qa','--entrypoint','envoy']
 try:
  subprocess.run(['docker','run','--rm',*opts,IMAGE,'--mode','validate','-c','/qa/stage.json'],check=True,stdout=subprocess.DEVNULL)
  subprocess.run(['docker','run','-d','--name',NAME,*opts,IMAGE,'-c','/qa/stage.json','--concurrency','1','--disable-hot-restart'],check=True,stdout=subprocess.DEVNULL)
  for _ in range(100):
   if all((d/(x+'.sock')).exists() for x in ('normal','upload','front')):break
   time.sleep(.1)
  def req(listener,path=PATH,method='POST',token=TOKEN,body=b'',slow=False,api=ANON):
   c=Unix(d/(listener+'.sock'));start=time.monotonic()
   try:
    c.putrequest(method,path)
    if token:c.putheader('Authorization','Bearer '+token)
    c.putheader('X-Forwarded-For','192.0.2.17');c.putheader('X-Request-ID','a4e2d680-007e-4ae9-a101-f2133f88e04d');c.putheader('X-Forwarded-Proto','https');c.putheader('apikey',api);c.putheader('X-Upsert','false');c.putheader('Content-Length',str(len(body)));c.putheader('Content-Type','image/jpeg');c.endheaders()
    if slow:
     for i in range(0,len(body),8192):
      try:c.send(body[i:i+8192])
      except (BrokenPipeError,ConnectionResetError):break
      if i+8192<len(body):time.sleep(1.30)
    elif body:c.send(body)
    r=c.getresponse();r.read();return r.status,round(time.monotonic()-start,3)
   finally:c.close()
  assert req('upload',token=None)[0]==401
  assert req('upload',token=TOKEN+'bad')[0]==401
  for p,m in [('/rest/v1/rpc/a','POST'),('/auth/v1/token','POST'),(PATH,'GET'),(PATH+'?x=1','POST'),(PATH.replace('/object/','//object/'),'POST')]:
   assert req('upload',p,m)[0] in (403,404),(p,m)
  assert req('front','/auth/v1/user','GET')[0]==200
  assert req('front','/rest/v1/rpc/pelak_metrics_v3_admin_report','POST')[0]==403
  assert req('front',token=None)[0]==401
  assert req('front',token=ANON)[0]==403
  assert req('front',token=NEW,api=NEW)[0]==403
  for k in (ANON,NEW):
   for p in ('/rest/v1/listings','/rest/v1/pelak_category_public_listings'):
    assert req('front',p,'GET',k,api=k)[0]==200
    assert req('front',p,'GET',k,api='unknown')[0]==401
   assert req('front','/rest/v1/rpc/pelak_metrics_v3_admin_report','POST',k,api=k)[0]==403
   assert req('front',PATH,'POST',TOKEN,b'Q',api=k)[0]==200

  assert req('front',PREFIX+'a/b.jpg')[0]==403
  assert req('front',PREFIX+'00000000-0000-4000-8000-000000000001/a.jpg')[0]==403
  assert req('front',token=TOKEN+'bad')[0]==401
  for p,m in [(PATH+'?x=1','POST'),(PATH.replace('/object/','//object/'),'POST'),(PATH,'GET')]:
   assert req('front',p,m)[0] in (200,400,404)
   if seen: assert not seen[-1][1].startswith('/upload/') or m=='GET'
  assert seen[0][4]=='192.0.2.17' and seen[0][5]=='a4e2d680-007e-4ae9-a101-f2133f88e04d',seen[0]
 
  with concurrent.futures.ThreadPoolExecutor(3) as ex:
   old=ex.submit(req,'normal',PATH,'POST',TOKEN,BODY,True)
   new=ex.submit(req,'front',PATH,'POST',TOKEN,BODY,True,NEW)
   ordinary=ex.submit(req,'front','/rest/v1/nonmetrics','POST',TOKEN,BODY,True)
   oldres=old.result();newres=new.result();ordinaryres=ordinary.result()
  assert ordinaryres[0]==408,ordinaryres
  assert oldres[0]==408,oldres
  assert newres[0]==200 and newres[1]>30,newres
  assert any(n==SIZE and digest==hashlib.sha256(BODY).hexdigest() and p.startswith('/upload/') and xff=='192.0.2.17' and rid=='a4e2d680-007e-4ae9-a101-f2133f88e04d' and proto=='https' and api in (ANON,NEW) and auth and upsert=='false' and ctype=='image/jpeg' for m,p,n,digest,xff,rid,proto,api,auth,upsert,ctype in seen)
  while time.time()<PREVIOUS_EXPIRES+1:time.sleep(.25)
  # Authenticated JWT remains valid, proving old apikey expiry comes from overlap guard rather than JWT expiration.
  assert req('front','/rest/v1/listings','GET',TOKEN,api=ANON)[0]==401
  assert req('front','/rest/v1/listings','GET',TOKEN,api=NEW)[0]==200
  assert req('front','/rest/v1/listings','GET',ANON,api=NEW)[0]==401
  assert req('front','/rest/v1/listings','GET',NEW,api=NEW)[0]==200
  print('PASS dual-key overlap before/after expiry,  both public listing paths, anon upload/analytics denied, authenticated new-key slow upload; synthetic normal',oldres,'upload',newres,'normal via front',ordinaryres,'exact bytes',SIZE,'auth scope and deny cases validated; no real data.')
 finally:
  subprocess.run(['docker','rm','-f',NAME],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  srv.shutdown();srv.server_close()
