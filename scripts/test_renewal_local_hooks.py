import base64,importlib.util,json,tempfile,unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('hooks',Path(__file__).with_name('renewal_local_hooks.py'));h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
def token(exp):
    b=lambda x:base64.urlsafe_b64encode(json.dumps(x,separators=(',',':')).encode()).rstrip(b'=')
    return b({'alg':'HS256'})+b'.'+b({'iss':'test','aud':'test','role':'anon','exp':exp})+b'.abc'
def fixture(w,k):
    (w/'served').mkdir(parents=True);m=[]
    for p,b in [('index.html',b'public '+k),('all/index.html',b'example '+k),('script.js',b'unchanged')]:
        f=w/'served'/p;f.parent.mkdir(exist_ok=True);f.write_bytes(b);m.append({'path':'/'+p,'sha256':h.H(b),'bytes':len(b),'type':'test'})
    (w/'manifest.json').write_bytes(json.dumps(m,separators=(',',':')).encode());(w/'meta.txt').write_text('unchanged extra');return h.H((w/'manifest.json').read_bytes())
class Tests(unittest.TestCase):
    def test_token_only_and_tamper(self):
        with tempfile.TemporaryDirectory() as x:
            p=Path(x);o,n=p/'old',p/'new';k,j=token(100),token(200);old=fixture(o,k);new,count,refs=h.stage_web(o,n,k,j,old);self.assertEqual((count,refs),(2,2));h.verify_web_delta(o,n,k,j,old,new)
            f=n/'served/script.js';f.write_bytes(b'tamper');m=json.loads((n/'manifest.json').read_bytes());e=next(e for e in m if e['path']=='/script.js');e.update(bytes=6,sha256=h.H(b'tamper'));(n/'manifest.json').write_bytes(json.dumps(m,separators=(',',':')).encode());
            with self.assertRaises(ValueError):h.verify_web_delta(o,n,k,j,old,h.H((n/'manifest.json').read_bytes()))
    def test_reject_unlisted(self):
        with tempfile.TemporaryDirectory() as x:
            p=Path(x);o=p/'old';k,j=token(100),token(200);v=fixture(o,k);(o/'served/extra.js').write_bytes(k)
            with self.assertRaises(ValueError):h.stage_web(o,p/'new',k,j,v)
    def test_runtime_map_preserves_mount_groups(self):
        with tempfile.TemporaryDirectory(prefix='r') as x:
            old={'sockets':{'normal_public':{'host':'/r/n/p.sock','normal':'/g/p.sock','front':'/normal/p.sock'},'normal_internal':{'host':'/r/n/i.sock','normal':'/g/i.sock','front':None},'front_public':{'host':'/r/f/p.sock','normal':None,'front':'/front/p.sock'},'metrics':{'host':'/r/m/g.sock','normal':'/metrics/g.sock','front':'/metrics/g.sock'}}}
            out=h.gen_runtime(old,'g12345678901234567890',Path(x));self.assertEqual(Path(out['sockets']['normal_public']['host']).parent,Path(out['sockets']['normal_internal']['host']).parent);self.assertEqual(len(h.path_map(old,out,'normal')),3)
    def test_source_pointer_and_digest(self):
        with tempfile.TemporaryDirectory() as x:
            p=Path(x);s=p/'src';s.mkdir();f=s/'a';f.write_text('a');ptr=p/'ptr.py';ptr.write_text('from pathlib import Path\nS=Path('+repr(str(s))+')\n');self.assertEqual(h.pointer_value(ptr,'S'),s);old=h.source_digest(s);f.write_text('b');self.assertNotEqual(old,h.source_digest(s))
if __name__=='__main__':unittest.main()
