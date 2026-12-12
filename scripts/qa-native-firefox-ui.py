from pathlib import Path
import json,re,subprocess,time,xml.etree.ElementTree as ET
OUT=Path('/tmp/pelak-native-ff-evidence');OUT.mkdir(exist_ok=True)
def cmd(*args,check=True):
 return subprocess.run(['adb',*args],capture_output=True,check=check,timeout=22).stdout
def screen(label): (OUT/(label+'.png')).write_bytes(cmd('exec-out','screencap','-p'))
def tree(label):
 cmd('shell','uiautomator','dump','/sdcard/pelak-ui.xml',check=False)
 raw=cmd('exec-out','cat','/sdcard/pelak-ui.xml',check=False)
 (OUT/(label+'.xml')).write_bytes(raw)
 try:
  r=ET.fromstring(raw);return [n.attrib for n in r.iter('node') if n.get('text') or n.get('content-desc')]
 except ET.ParseError:return []
def label(n):return (n.get('text','')+' '+n.get('content-desc','')).strip()
def tap(n):
 q=[int(s) for s in re.findall(r'\d+',n.get('bounds',''))]
 if len(q)==4:cmd('shell','input','tap',str((q[0]+q[2])//2),str((q[1]+q[3])//2));time.sleep(1.0);return True
 return False
def open_url(url):
 return cmd('shell','am','start','-W','-a','android.intent.action.VIEW','-d',url,'--ez','automationtest','true','-p','org.mozilla.firefox',check=False).decode(errors='replace')
print('FIREFOX_PACKAGE',cmd('shell','dumpsys','package','org.mozilla.firefox').decode(errors='replace').split('versionName=',1)[-1].splitlines()[0],flush=True)
print('ANDROID_VIEW',open_url('https://pelakauto.ir/?native-ff-check=1'),flush=True);time.sleep(7)
for n in range(3):
 ns=tree('initial-'+str(n))
 if any(re.search('پلاک|آگهی|جست‌وجو',label(it)) for it in ns):break
 onboarding=next((it for it in ns if re.fullmatch(r'(?i)skip(?: for now)?|not now|start browsing|continue without signing in|continue to browser',label(it))),None)
 if onboarding is None:break
 tap(onboarding)
screen('normal-start')
ns=tree('normal-start')
menu=next((it for it in ns if re.search(r'باز کردن منوی اصلی|^منو(?: Menu)?$',label(it))),None)
hit=tap(menu) if menu else False
screen('normal-after-menu');ns=tree('normal-after-menu')
close=next((it for it in ns if 'بستن منو' in label(it)),None)
print('FIREFOX_NATIVE_MENU',json.dumps({'found':menu is not None,'tapped':hit,'opens':close is not None,'visible_labels':[label(x) for x in ns][:28]},ensure_ascii=False),flush=True)
if close:tap(close)
for k in range(8):cmd('shell','input','swipe','350','1270','350','285','220');time.sleep(.45)
screen('normal-footer');ns=tree('normal-footer')
print('FIREFOX_NATIVE_FOOTER',json.dumps({'mode':'normal','visible_labels':[label(x) for x in ns][:28]},ensure_ascii=False),flush=True)
print('ANDROID_VIEW',open_url('https://pelakauto.ir/?classic=1&native-ff-check=1'),flush=True);time.sleep(7)
screen('classic-start')
for k in range(8):cmd('shell','input','swipe','350','1270','350','285','220');time.sleep(.45)
screen('classic-footer');ns=tree('classic-footer')
print('FIREFOX_NATIVE_FOOTER',json.dumps({'mode':'classic','visible_labels':[label(x) for x in ns][:28]},ensure_ascii=False),flush=True)
