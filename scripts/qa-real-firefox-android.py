from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import json,re,subprocess,threading,time
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError,URLError

class App(SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path.startswith('/missing'):
   data=Path('index.html').read_text(encoding='utf-8')
   data=re.sub(r'[^/"\s]*pelak-(approved-ui|visual-polish)[.](js|css)',lambda m:'blocked-'+m[1]+'.'+m[2],data).encode()
   self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
  if self.path.startswith('/api/public-feed'):
   data=b'{"v":1,"snapshot":"2026-12-12T03:00:00Z","hasMore":false,"rows":[]}'
   self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(data);return
  return super().do_GET()
 def log_message(self,*args):pass

def w(method,path,body=None):
 h={'Content-Type':'application/json'}
 data=json.dumps(body).encode() if body is not None else None
 try:
  with urlopen(Request('http://127.0.0.1:4444'+path,data,headers=h,method=method),timeout=48) as r:
   return json.load(r)['value']
 except HTTPError as e:
  raise RuntimeError(e.read().decode()[:2500])

httpd=ThreadingHTTPServer(('127.0.0.1',8765),App)
threading.Thread(target=httpd.serve_forever,daemon=True).start()
with open('/tmp/gecko-android-qa.log','w') as log:
 process=subprocess.Popen(['/tmp/geckodriver','--port','4444','--log','debug','--android-storage','sdcard'],stdout=log,stderr=subprocess.STDOUT)
 try:
  for i in range(24):
   try:w('GET','/status');break
   except (RuntimeError,URLError):time.sleep(.5)
  # Recent desktop host capability negotiation may reject the explicit Android platform selector;
  # androidPackage/deviceSerial are what actually select Firefox on the attached emulator.
  serial=subprocess.check_output(['adb','get-serialno'],text=True).strip()
  fx={'androidPackage':'org.mozilla.firefox','androidDeviceSerial':serial,'androidIntentArguments':['-a','android.intent.action.VIEW','-d','about:blank','--ez','automationtest','true']}
  session=None
  for caps in [{'pageLoadStrategy':'eager','moz:firefoxOptions':fx},{'browserName':'firefox','pageLoadStrategy':'eager','moz:firefoxOptions':fx}]:
   try:
    session=w('POST','/session',{'capabilities':{'alwaysMatch':caps,'firstMatch':[{}]}});break
   except RuntimeError as err: print('GECKOVIEW_SESSION',str(err)[:900],flush=True)
  if not session:raise RuntimeError('No GeckoView Android WebDriver session')
  key='/session/'+session['sessionId']
  def js(s):return w('POST',key+'/execute/sync',{'script':s,'args':[]})
  def tap(selector):
   point=js("const e=document.querySelector("+json.dumps(selector)+");if(!e)return null;const r=e.getBoundingClientRect();return [Math.round(r.left+r.width/2),Math.round(r.top+r.height/2)]")
   if point is None:raise RuntimeError('Missing element '+selector)
   x,y=point
   w('POST',key+'/actions',{'actions':[{'type':'pointer','id':'fp','parameters':{'pointerType':'touch'},'actions':[{'type':'pointerMove','duration':0,'x':x,'y':y},{'type':'pointerDown','button':0},{'type':'pause','duration':50},{'type':'pointerUp','button':0}]}]})
  try:
   print('ANDROID_ENGINE',session['capabilities'].get('browserVersion'),js('return navigator.userAgent'),flush=True)
   for label,url in [
    ('live','https://pelakauto.ir/?ff-android-qa=normal'),
    ('classic','https://pelakauto.ir/?classic=1&ff-android-qa=classic'),
    ('missing','http://127.0.0.1:8765/missing'),
   ]:
    try:
     w('POST',key+'/url',{'url':url})
     initial=js("""const menu=document.querySelector('#pelakMenuTrigger');
      const r=menu?.getBoundingClientRect(), hit=r&&document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      return {ua:navigator.userAgent,host:location.host,ready:document.readyState,classes:document.documentElement.className,
        overlay:!!document.getElementById('pelak-site-startup'),hit:hit?.id,viewport:innerWidth,screenHeight:innerHeight};""")
     tap('#pelakMenuTrigger')
     opened=js("return document.getElementById('pelakDrawer')?.getAttribute('aria-hidden')==='false'")
     if opened:tap('#pelakCloseMenu')
     geom=js("""let f=document.querySelector('footer.foot');if(!f)return null;
       const r=f.getBoundingClientRect(), s=document.scrollingElement, more=f.querySelector('.pv-footer-more');
       return {tail:Math.max(0,s.scrollHeight-(r.bottom+scrollY)),footer:getComputedStyle(f).display,
        height:r.height,bodyMin:getComputedStyle(document.body).minHeight,moreOpen:more?.open??null,
        overflow:s.scrollWidth-innerWidth,visualHeight:window.visualViewport?.height};""")
     print('GECKOVIEW_RESULT',json.dumps({'mode':label,'setup':initial,'menuOpens':opened,'footer':geom}),flush=True)
    except Exception as e:print('GECKOVIEW_FAIL',label,str(e)[:800],flush=True)
  finally:w('DELETE',key)
 finally: process.terminate();httpd.shutdown()
