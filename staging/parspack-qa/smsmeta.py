#!/usr/bin/env python3
"""Identify only non-secret relay metadata for safe, read-only SMS credit test."""
import ast, pathlib, re
root=pathlib.Path('/opt/pelak-qa-20261223')
assert pathlib.Path.cwd()==root
src=pathlib.Path('/opt/pelak-otp-relay-stage/relay.py')
assert src.is_file() and not src.is_symlink()
text=src.read_text()
tree=ast.parse(text)
names=set()
for node in ast.walk(tree):
 if isinstance(node,ast.Call) and node.args and isinstance(node.args[0],ast.Constant) and isinstance(node.args[0].value,str):
  if isinstance(node.func,ast.Attribute) and node.func.attr in ('getenv','get') and re.fullmatch('[A-Z][A-Z0-9_]{3,63}',node.args[0].value):names.add(node.args[0].value)
 if isinstance(node,ast.Subscript) and isinstance(node.slice,ast.Constant) and isinstance(node.slice.value,str) and re.fullmatch('[A-Z][A-Z0-9_]{3,63}',node.slice.value):names.add(node.slice.value)
print('Known setting names only:',', '.join(sorted(names)))
print('Functions:',', '.join(sorted({x.name for x in ast.walk(tree) if isinstance(x,(ast.FunctionDef,ast.AsyncFunctionDef))})))
for base in ('/etc/systemd/system','/lib/systemd/system'):
 for p in pathlib.Path(base).glob('*pelak*.service'):
  if not p.is_file():continue
  t=p.read_text()
  for l in t.splitlines():
   if l.strip().startswith('EnvironmentFile='):
    path=l.split('=',1)[1].strip().lstrip('-')
    if re.fullmatch(r'/[A-Za-z0-9_./-]+',path):print('Service:',p.name,'env file:',path)
   elif l.strip().startswith('ExecStart=') and 'relay.py' in l:print('Service relay:',p.name)
for candidate in src.parent.iterdir():
 if candidate.is_file() and candidate.name.startswith('.') and re.fullmatch(r'\.[A-Za-z0-9_.-]+',candidate.name): print('Private config filename:',candidate.name)
print('No key values accessed or printed.')
