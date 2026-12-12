
import functools, http.server, json, pathlib, re, threading, time
from urllib.parse import urlparse
from xml.etree import ElementTree as ET
import subprocess

out=pathlib.Path('/tmp/pelak-native-ff-evidence')
out.mkdir(exist_ok=True)
events={}
app='org.mozilla.firefox'
def adb(*args,check=True):
    return subprocess.run(['adb',*args],capture_output=True,check=check,timeout=22).stdout

instrument=r"""
<script>
(() => {
 const mode=new URLSearchParams(location.search).get('qa');
 const describe=(e)=>[e.tagName,e.id,String(e.className?.baseVal??e.className).slice(0,100)];
 const rect=(el)=>{if(!el)return null;const p=el.getBoundingClientRect(),s=getComputedStyle(el);return {x:p.x,y:p.y,w:p.width,h:p.height,display:s.display,position:s.position,visibility:s.visibility,overflow:s.overflow};};
 function snapshot(event){
  const drawer=document.querySelector('#pelakDrawer'),panel=drawer.firstElementChild,button=document.querySelector('#pelakCloseMenu');
  const footer=document.querySelector('footer.foot'),doc=document.scrollingElement,f=footer?.getBoundingClientRect(),b=button.getBoundingClientRect();
  const top=f?Math.round(f.bottom+window.scrollY):0;
  const over=f?[...document.body.querySelectorAll('*')].map(e=>[e,e.getBoundingClientRect()]).filter(([e,r])=>r.width>0&&r.height>0&&r.bottom+scrollY>top+1&&getComputedStyle(e).position!=='fixed').sort((a,b)=>b[1].bottom-a[1].bottom).slice(0,8).map(([element,r])=>[describe(element), Math.round(r.bottom+scrollY-top), getComputedStyle(element).position]):[];
  const x=b.left+b.width/2,y=b.top+b.height/2;
  const hit=document.elementFromPoint(x,y), visual=window.visualViewport;
  const root=document.documentElement;
  const cw=root.clientWidth,ch=root.clientHeight;
  const horizontal=[...document.body.querySelectorAll('*')].map(e=>[e,e.getBoundingClientRect()]).filter(([e,r])=>r.width>0&&r.height>0&&(r.right>cw+1||r.left< -1)).sort((a,b)=>Math.max(b[1].right-cw,-b[1].left)-Math.max(a[1].right-cw,-a[1].left)).slice(0,14).map(([element,r])=>[describe(element),Math.round(r.left),Math.round(r.right),getComputedStyle(element).position]);
  fetch('/__metrics',{method:'POST',body:JSON.stringify({mode,event,menuOpen:drawer.classList.contains('open'),root:document.documentElement.className,vh:innerHeight,vw:innerWidth,cw,ch,visual:{w:visual.width,h:visual.height,scale:visual.scale,x:visual.offsetLeft,y:visual.offsetTop},docHeight:doc.scrollHeight,docWidth:doc.scrollWidth,scrolled:scrollY,body:rect(document.body),horizontal,drawer:rect(drawer),panel:rect(panel),close:rect(button),hitClose:button.contains(hit),footer:rect(footer),tail:f?doc.scrollHeight-top:null,afterFooter:over})}).catch(()=>{});
 }
 document.addEventListener('click',e=>{
  if(e.target.closest('#pelakMenuTrigger'))setTimeout(()=>snapshot('tap'),350);
  if(e.target.closest('#pelakCloseMenu')||e.target.id==='pelakDrawer') setTimeout(()=>{window.scrollTo({top:document.scrollingElement.scrollHeight,behavior:'instant'});setTimeout(()=>snapshot('footer'),400)},350);
 });
})();
</script>
"""
class Serve(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        u=urlparse(self.path)
        if u.path=='/' and u.query in ('qa=baseline','qa=skip','qa=combined'):
            raw=pathlib.Path('index.html').read_text()
            if u.query!='qa=baseline':
                styles=pathlib.Path('scripts/qa-skip-candidate.css.html').read_text()
                if u.query=='qa=combined': styles+=pathlib.Path('scripts/qa-drawer-candidate.css.html').read_text()+pathlib.Path('scripts/qa-bottom-candidate.css.html').read_text()
                raw=raw.replace('</head>',styles+'</head>',1)
            raw=raw.replace('</body>',instrument+'</body>',1)
            data=raw.encode()
            self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(data);return
        super().do_GET()
    def do_POST(self):
        if self.path!='/__metrics': self.send_error(404);return
        row=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        events[row['mode'],row['event']]=row
        print('PELAK_GEOMETRY',json.dumps(row,ensure_ascii=False),flush=True)
        self.send_response(204);self.end_headers()
    def log_message(self,*a): pass

threading.Thread(target=http.server.ThreadingHTTPServer(('127.0.0.1',8765),Serve).serve_forever,daemon=True).start()
def tree(name):
    adb('shell','uiautomator','dump','/sdcard/pelak-layout.xml',check=False)
    raw=adb('exec-out','cat','/sdcard/pelak-layout.xml',check=False)
    (out/(name+'.xml')).write_bytes(raw)
    try: return [n.attrib for n in ET.fromstring(raw).iter('node')]
    except ET.ParseError: return []
def label(n): return (n.get('text','')+' '+n.get('content-desc','')).strip()
def tap(n):
    x,y,a,b=map(int,re.findall(r'\d+',n['bounds']))
    if a<=x or b<=y:return False
    adb('shell','input','tap',str((x+a)//2),str((y+b)//2));return True
def screen(name): (out/(name+'.png')).write_bytes(adb('exec-out','screencap','-p'))
def expect(mode,event):
    for _ in range(25):
        if (mode,event) in events:return events[mode,event]
        time.sleep(.2)
    raise RuntimeError(f'{mode}: no live JS receipt for {event}')
for mode in ('baseline','skip','combined'):
    adb('shell','am','force-stop',app)
    start=adb('shell','am','start','-W','-a','android.intent.action.VIEW','-d',f'http://127.0.0.1:8765/?qa={mode}','--ez','automationtest','true','-p',app).decode()
    print('PELAK_ANDROID_VIEW',mode,start,flush=True)
    time.sleep(6)
    for i in range(5):
        ns=tree(mode+'-start')
        menu=next((x for x in ns if x.get('resource-id')=='pelakMenuTrigger' and x.get('clickable')=='true'),None)
        if menu:break
        other=next((x for x in ns if re.fullmatch(r'(?i)skip(?: for now)?|not now|start browsing|continue without signing in|continue to browser',label(x))),None)
        if other:tap(other)
        time.sleep(1)
    if not menu: raise RuntimeError(mode+': Firefox did not reach Pelak menu')
    screen(mode+'-start')
    assert tap(menu)
    m=expect(mode,'tap')
    screen(mode+'-open');ns=tree(mode+'-open')
    close=next((x for x in ns if x.get('resource-id')=='pelakCloseMenu' and x.get('clickable')=='true'),None)
    if close and tap(close): pass
    else: adb('shell','input','tap','20','340')
    f=expect(mode,'footer')
    screen(mode+'-footer')
    if mode=='combined':
        assert m['menuOpen'] and m['hitClose'] and m['panel']['h']>=m['ch']-2 and m['panel']['w']>100 and close, m
        assert not f['menuOpen'] and f['footer'] and f['footer']['h']>0 and abs(f['tail']) <= 2 and f['docWidth'] <= f['cw']+2, f
print('PELAK_FIREFOX_DRAWER_AND_FOOTER_CAPTURE_COMPLETE',flush=True)
