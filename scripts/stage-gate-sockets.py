"""Offline, SHA-pinned gate launcher clone. Changes exactly two reviewed Python string literals.
No socket creation, process/service operations, network or production access."""
import argparse,ast,hashlib,os,pathlib,re
p=argparse.ArgumentParser()
for k in ('input','input-sha256','output','old-socket','new-socket','old-upstream','new-upstream'):p.add_argument('--'+k,required=True)
a=p.parse_args();assert os.getuid()==0
src=pathlib.Path(a.input);out=pathlib.Path(a.output);assert src.is_file() and not src.is_symlink() and not out.exists() and not out.is_symlink()
paths=[a.old_socket,a.new_socket,a.old_upstream,a.new_upstream]
assert len(set(paths))==4 and all(re.fullmatch(r'/[A-Za-z0-9_./-]+\.sock',x) and '..' not in pathlib.PurePosixPath(x).parts for x in paths)
assert not pathlib.Path(a.new_socket).exists() and not pathlib.Path(a.new_upstream).exists()
assert pathlib.PurePosixPath(a.old_socket).parent!=pathlib.PurePosixPath(a.new_socket).parent
raw=src.read_bytes();assert hashlib.sha256(raw).hexdigest()==a.input_sha256
s=raw.decode();tree=ast.parse(s)
pairs={a.old_socket:a.new_socket,a.old_upstream:a.new_upstream}
for old,new in pairs.items():
 matches=[n for n in ast.walk(tree) if isinstance(n,ast.Constant) and n.value==old]
 assert len(matches)==1 and s.count(old)==1 and new not in s
# Reviewed gate-run shape: path=Path('...'); upstream='...' must be same top-level assignment targets.
def assigns(t):
 d={}
 for x in t.body:
  if isinstance(x,ast.Assign) and len(x.targets)==1 and isinstance(x.targets[0],ast.Name):d[x.targets[0].id]=x.value
 return d
d=assigns(tree);assert isinstance(d['path'],ast.Call) and isinstance(d['path'].func,ast.Name) and d['path'].func.id=='Path' and len(d['path'].args)==1 and isinstance(d['path'].args[0],ast.Constant) and d['path'].args[0].value==a.old_socket
assert isinstance(d['upstream'],ast.Constant) and d['upstream'].value==a.old_upstream
new_s=s
for old,new in pairs.items():new_s=new_s.replace(old,new)
new_tree=ast.parse(new_s)
class Reverse(ast.NodeTransformer):
 def visit_Constant(self,n):
  for old,new in pairs.items():
   if n.value==new:return ast.copy_location(ast.Constant(old),n)
  return n
assert ast.dump(Reverse().visit(new_tree),include_attributes=False)==ast.dump(tree,include_attributes=False)
fd=os.open(out,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
with os.fdopen(fd,'wb') as f:f.write(new_s.encode());f.flush();os.fsync(f.fileno())
print('STAGED ONLY gate launcher SHA256',hashlib.sha256(out.read_bytes()).hexdigest(),'exact two socket literals; all remaining AST/source bytes unchanged')
