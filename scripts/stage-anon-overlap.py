"""Offline exact two-config staging only. No services, sockets, network, or production changes.
Private input files and exact SHA required. Plan contains exact pipe-path mappings only.
Approved Lua anchors are the exact first three declarations in each known HCM filter.
Never prints tokens or derived configs; creates fresh mode-0600 candidates only."""
import argparse,base64,copy,hashlib,json,os,pathlib,re,time
p=argparse.ArgumentParser()
for k in ('normal-input','normal-sha256','front-input','front-sha256','old-key-file','new-key-file','plan','output-dir'):p.add_argument('--'+k,required=True)
a=p.parse_args()
assert os.getuid()==0
def read_private(n):
 x=pathlib.Path(n);assert x.is_file() and not x.is_symlink() and x.stat().st_mode&0o077==0
 return x.read_bytes()
def decode_key(k):
 assert re.fullmatch(r'[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+',k)
 q=k.split('.')[1];c=json.loads(base64.urlsafe_b64decode(q+'='*(-len(q)%4)));assert c.get('role')=='anon' and isinstance(c.get('exp'),int)
 return c
def get_key(n):
 k=read_private(n).decode().strip();return k,decode_key(k)
old,oc=get_key(a.old_key_file);new,nc=get_key(a.new_key_file)
now=int(time.time());assert old!=new and nc['exp']>oc['exp']>now and all(oc.get(k)==nc.get(k) for k in ('iss','aud','role'))
plan=json.loads(read_private(a.plan));assert set(plan)=={'normal','front'}
def sha(b):return hashlib.sha256(b).hexdigest()
def strings(o,path=()):
 if isinstance(o,dict):
  for k,v in o.items():yield from strings(v,path+(k,))
 elif isinstance(o,list):
  for i,v in enumerate(o):yield from strings(v,path+(i,))
 elif isinstance(o,str):yield path,o
def ref(o,path):
 for k in path[:-1]:o=o[k]
 return o,path[-1]
def count(o,k):return sum(v.count(k) for _,v in strings(o))
def pipe_paths(o,path=()):
 if isinstance(o,dict):
  if 'pipe' in o and isinstance(o['pipe'],dict) and isinstance(o['pipe'].get('path'),str):yield path+('pipe','path'),o['pipe']['path']
  for k,v in o.items():yield from pipe_paths(v,path+(k,))
 elif isinstance(o,list):
  for i,v in enumerate(o):yield from pipe_paths(v,path+(i,))
def all_listening(o):
 return [l['address']['pipe']['path'] for l in o['static_resources']['listeners']]+([o['admin']['address']['pipe']['path']] if 'admin' in o else [])
def stage(which,filename,expected_hash):
 raw=read_private(filename);assert sha(raw)==expected_hash
 x=json.loads(raw);assert 'dynamic_resources' not in x;before=copy.deepcopy(x)
 expected={'normal':2,'front':1}[which];assert count(x,old)==expected and count(x,new)==0
 q=plan[which];assert set(q)=={'sockets'}
 done=set();previous=[]
 indexes=[0,1] if which=='normal' else [1]
 for ix in indexes:
  path=('static_resources','listeners',ix,'filter_chains',0,'filters',0,'typed_config','http_filters',2,'typed_config','default_source_code','inline_string')
  node,k=ref(x,path);v=node[k];lines=v.splitlines(keepends=True);assert len(lines)>=4
  # Exact current production Lua anchor. No arbitrary replacements or predicates.
  assert lines[0].rstrip('\r\n')=='local anon = "'+old+'"'
  m=re.fullmatch(r'local previous_anon = "([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)"(\r?\n)',lines[1]);assert m
  prev=m.group(1);pc=decode_key(prev)
  expiry=re.fullmatch(r'local previous_expires = ([0-9]+)(\r?\n)',lines[2]);assert expiry and int(expiry.group(1))==pc['exp'], 'previous expiry must exactly match JWT exp'
  assert prev!=old and prev!=new and pc['exp']<=now and all(pc.get(k)==oc.get(k) for k in ('iss','aud','role')), 'previous anon still valid or different identity; do not drop'
  # Confirm both variable names remain referenced in existing logic. Keep all predicate bytes exact.
  rest=''.join(lines[3:]);assert re.search(r'\bprevious_anon\b',rest) and re.search(r'\banon\b',rest) and re.search(r'\bprevious_expires\b',rest)
  assert re.search(r'os\.time\(\)\s*<\s*previous_expires',rest), 'existing time guard required'
  assert old not in rest and new not in rest and prev not in rest
  previous.append({'sha256':hashlib.sha256(prev.encode()).hexdigest(),'exp':pc['exp']})
  nl='\r\n' if lines[0].endswith('\r\n') else '\n';lines[0]='local anon = "'+new+'"'+nl;lines[1]='local previous_anon = "'+old+'"'+m.group(2);lines[2]='local previous_expires = '+str(oc['exp'])+expiry.group(2)
  node[k]=''.join(lines);assert node[k].splitlines(keepends=True)[3:]==v.splitlines(keepends=True)[3:];done.add(path)
 assert count(x,old)==expected and count(x,new)==expected,'dual-key exact reference counts must overlap'
 assert {path for path,v in strings(before) if old in v} == done,'every old-key Lua location must be reviewed'
 mappings=q['sockets'];assert isinstance(mappings,dict) and mappings and len(set(mappings.values()))==len(mappings)
 for k,v in mappings.items():
  assert k!=v and all(re.fullmatch(r'/[0-9A-Za-z_./-]+\.sock',t) and '..' not in pathlib.PurePosixPath(t).parts for t in (k,v))
 found=set()
 for path,v in list(pipe_paths(x)):
  if v in mappings:
   node,k=ref(x,path);node[k]=mappings[v];found.add(v)
 assert found==set(mappings),'unused socket mapping'
 assert not set(all_listening(before))&set(all_listening(x)),'side-by-side staging must not bind ANY old listener'
 # Check all values outside explicitly modified Lua and pipe fields are unchanged.
 d=dict(strings(before));e=dict(strings(x));assert d.keys()==e.keys()
 changes={path for path in d if d[path]!=e[path]};pipechanges={path for path,v in pipe_paths(before) if v in mappings}
 assert changes<=done|pipechanges
 out=(json.dumps(x,separators=(',',':'))+'\n').encode()
 return out,x,{'kind':which,'sha256':sha(out),'old_refs':expected,'new_refs':expected,'lua_fields':len(done),'socket_fields':len(pipechanges),'expired_previous':previous,'overlap_until':oc['exp']}
normal,n,nr=stage('normal',a.normal_input,a.normal_sha256)
front,f,fr=stage('front',a.front_input,a.front_sha256)
assert not set(all_listening(n))&set(all_listening(f))
# Front must reference at least one new normal listener; no old normal listener remains referenced.
oldnormal=json.loads(read_private(a.normal_input));fpipe={v for _,v in pipe_paths(f)}
assert fpipe&set(all_listening(n)) and not fpipe&set(all_listening(oldnormal))
od=pathlib.Path(a.output_dir);assert od.is_dir() and not od.is_symlink() and od.stat().st_mode&0o077==0
targets=[od/'normal-candidate.private.json',od/'front-candidate.private.json']
assert not any(t.exists() or t.is_symlink() for t in targets)
for t,b in zip(targets,(normal,front)):
 fd=os.open(t,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
 with os.fdopen(fd,'wb') as fobj:fobj.write(b);fobj.flush();os.fsync(fobj.fileno())
print(json.dumps({'staged_only':True,'configs':[nr,fr]},sort_keys=True))
