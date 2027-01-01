"""Read-only private inspection. Inputs local; output only public-key fingerprints/expiry, match counts, structural paths.
Never prints JWT values, embedded config strings or user data; does not connect or write."""
import argparse,base64,hashlib,json,pathlib,re,time
p=argparse.ArgumentParser()
p.add_argument('--old-key-file',required=True);p.add_argument('--new-key-file',required=True)
p.add_argument('--config',action='append',default=[],help='local JSON config; repeat')
p.add_argument('--text',action='append',default=[],help='local deployed public key/JS file; repeat')
a=p.parse_args()
def key(path):
 k=pathlib.Path(path).read_text().strip()
 if not re.fullmatch(r'[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+',k):raise ValueError('input must be one JWT')
 t=k.split('.')[1];claims=json.loads(base64.urlsafe_b64decode(t+'='*(-len(t)%4)))
 if claims.get('role')!='anon' or not isinstance(claims.get('exp'),int):raise ValueError('input must be anon JWT with expiry')
 return k,{'sha256':hashlib.sha256(k.encode()).hexdigest(),'exp':claims['exp'],'seconds_left':claims['exp']-int(time.time()),'role':'anon'}
old,op=key(a.old_key_file);new,np=key(a.new_key_file);assert old!=new
print(json.dumps({'old':op,'new':np},sort_keys=True))
# Only known schema field names or numeric indices are reported; unknown keys are hashed.
safe={'static_resources','listeners','filter_chains','filters','typed_config','http_filters','route_config','virtual_hosts','routes','route','match','default_source_code','inline_string','inline_code','local_jwks','inline_string','providers','request_headers_to_add','header','value','rules','requires','name'}
def walk(o,path=()):
 if isinstance(o,dict):
  for k,v in o.items():
   # Never print unknown map key or private token.
   n=k if k in safe else '$'+hashlib.sha256(k.encode()).hexdigest()[:8]
   yield from walk(v,path+(n,))
 elif isinstance(o,list):
  for n,v in enumerate(o):yield from walk(v,path+(str(n),))
 elif isinstance(o,str):
  c=(o.count(old),o.count(new))
  if max(c)>0:yield {'path':'/'.join(path),'old':c[0],'new':c[1]}
for n,x in enumerate(a.config):
 b=pathlib.Path(x).read_bytes();matches=list(walk(json.loads(b)));print(json.dumps({'kind':'config','ordinal':n,'sha256':hashlib.sha256(b).hexdigest(),'matches':matches,'old_total':sum(m['old'] for m in matches),'new_total':sum(m['new'] for m in matches)},sort_keys=True))
for n,x in enumerate(a.text):
 b=pathlib.Path(x).read_bytes();print(json.dumps({'kind':'text','ordinal':n,'sha256':hashlib.sha256(b).hexdigest(),'old_total':b.count(old.encode()),'new_total':b.count(new.encode())},sort_keys=True))
