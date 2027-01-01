#!/usr/bin/env python3
"""Synthetic Caddy 2.6.2 Unix upstream symlink/keepalive test. No network ports, production config/data.
Run with exact existing binary path: PELAK_SYNTHETIC_QA=YES python3 ... --caddy /path/caddy."""
import argparse,http.client,json,os,pathlib,socket,socketserver,subprocess,tempfile,threading,time
from http.server import BaseHTTPRequestHandler
p=argparse.ArgumentParser();p.add_argument('--caddy',required=True);a=p.parse_args()
assert os.environ.get('PELAK_SYNTHETIC_QA')=='YES'
binary=pathlib.Path(a.caddy);assert binary.is_absolute() and binary.is_file()
v=subprocess.check_output([str(binary),'version'],text=True).strip();assert v.startswith('v2.6.2'),v
class Server(socketserver.ThreadingUnixStreamServer):
 daemon_threads=True
 def __init__(self,path,label):
  self.label=label;self.drain=False;self.requests=0;self.connections=set();super().__init__(str(path),Handler)
class Handler(BaseHTTPRequestHandler):
 protocol_version='HTTP/1.1'
 def log_message(self,*args):pass
 def do_GET(self):
  self.server.requests+=1;self.server.connections.add(id(self.connection))
  b=self.server.label.encode();self.send_response(200);self.send_header('Content-Length',str(len(b)))
  if self.server.drain:self.send_header('Connection','close');self.close_connection=True
  self.end_headers();self.wfile.write(b);self.wfile.flush()
class Unix(http.client.HTTPConnection):
 def __init__(self,p):super().__init__('localhost',timeout=4);self.p=p
 def connect(self):self.sock=socket.socket(socket.AF_UNIX,socket.SOCK_STREAM);self.sock.settimeout(4);self.sock.connect(str(self.p))
with tempfile.TemporaryDirectory(prefix='pelak-caddy-keepalive-qa-') as td:
 d=pathlib.Path(td);os.chmod(d,0o700);old=d/'old.sock';new=d/'new.sock';active=d/'active.sock';front=d/'caddy.sock'
 o=Server(old,'old');n=Server(new,'new')
 for s in (o,n):threading.Thread(target=s.serve_forever,daemon=True).start()
 active.symlink_to(old)
 cfg={'admin':{'disabled':True},'apps':{'http':{'servers':{'qa':{'listen':['unix/'+str(front)],'automatic_https':{'disable':True},'routes':[{'handle':[{'handler':'reverse_proxy','upstreams':[{'dial':'unix/'+str(active)}],'transport':{'protocol':'http'}}]}]}}}}}
 f=d/'config.json';f.write_text(json.dumps(cfg));f.chmod(0o600)
 def swap(target):
  tmp=d/'next.sock';tmp.symlink_to(target);os.replace(tmp,active)
 def req(close=False):
  c=Unix(front)
  try:
   c.request('GET','/health',headers={'Connection':'close'} if close else {});r=c.getresponse();b=r.read();assert r.status==200;return b.decode()
  finally:c.close()
 proc=None
 def stop():
  global proc
  if proc is not None:
   proc.terminate()
   try:proc.wait(timeout=10)
   except subprocess.TimeoutExpired:proc.kill();proc.wait()
   proc=None
  if front.exists():assert front.is_socket();front.unlink()
 def start():
  global proc
  subprocess.run([str(binary),'validate','--config',str(f)],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  proc=subprocess.Popen([str(binary),'run','--config',str(f)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,env={**os.environ,'XDG_DATA_HOME':str(d/'caddy-data'),'XDG_CONFIG_HOME':str(d/'caddy-config')})
  for _ in range(100):
   if front.exists():break
   if proc.poll() is not None:raise RuntimeError('synthetic Caddy exited')
   time.sleep(.05)
  assert front.exists()
 try:
  start()
  assert req()=='old' and req()=='old'
  before=o.requests;swap(new)
  after=[req(),req()]
  assert after==['old','old'],after
  assert o.requests==before+2 and n.requests==0
  # Closing the OLD upstream's HTTP connection through normal response semantics forces
  # the next dial to follow new symlink. This does not stop Caddy or either backend.
  o.drain=True;assert req()=='old';assert req()=='new';assert req()=='new'
  n.drain=True;o.drain=False;swap(old);assert req()=='new';assert req()=='old'
  assert proc.poll() is None and old.exists() and new.exists()
  # Independently observe whether downstream client close affects upstream; don't assume.
  n.drain=False;swap(new);client_close=req(close=True);following=req();assert client_close in ('old','new') and following in ('old','new')
  print('PASS Caddy v2.6.2 Unix symlink switch alone reused old upstream; upstream Connection:close forced new dial; reverse rollback required upstream close. Client-close observation:',client_close,following,'Both mock listeners and Caddy remained active.')
  # Exact Caddyfile option must adapt to JSON only; never bind external sockets.
  cf=d/'Caddyfile';cf.write_text('http://localhost {\n reverse_proxy unix/'+str(active)+' {\n  transport http {\n   keepalive off\n  }\n }\n}\n')
  adapted=json.loads(subprocess.check_output([str(binary),'adapt','--adapter','caddyfile','--config',str(cf)],stderr=subprocess.DEVNULL))
  def walk(x):
   if isinstance(x,dict):
    yield x
    for v in x.values():yield from walk(v)
   elif isinstance(x,list):
    for v in x:yield from walk(v)
  assert any(x.get('protocol')=='http' and x.get('keep_alive',{}).get('enabled') is False for x in walk(adapted))
  # Controlled restart of ONLY synthetic Caddy; mock old/new gateways stay live.
  stop();o.drain=n.drain=False;swap(old)
  cfg['apps']['http']['servers']['qa']['routes'][0]['handle'][0]['transport']['keep_alive']={'enabled':False}
  f.write_text(json.dumps(cfg));start()
  assert req()=='old' and req()=='old';swap(new);assert req()=='new' and req()=='new'
  swap(old);assert req()=='old' and req()=='old'
  assert old.exists() and new.exists() and proc.poll() is None
  print('PASS exact Caddyfile keepalive off adapts; API-only transport with keepalive disabled followed every atomic Unix symlink switch/rollback immediately, no backend restart.')
 finally:
  stop()
  for s in (o,n):s.shutdown();s.server_close()
