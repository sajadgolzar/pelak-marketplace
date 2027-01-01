"""Print only redacted structural predicate context for exact OLD anon references. No private config contents or credentials."""
import argparse, json, pathlib, re
p=argparse.ArgumentParser();p.add_argument('--old-key-file',required=True);p.add_argument('--config',action='append',required=True);a=p.parse_args()
old=pathlib.Path(a.old_key_file).read_text().strip();assert re.fullmatch(r'[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+',old)
safe={'authorization','apikey','Bearer ','bearer ','anon','authenticated','service_role','role','sub',':path',':method'}
# Redact all Lua literals except known structural header/role labels and exact old anon marker.
def skeleton(line):
 line=line.replace(old,'<OLD_PUBLIC_ANON>')
 line=re.sub(r'(["\'])(?:\\.|(?!\1).)*?\1',lambda m:m[0] if m[0][1:-1] in safe or '<OLD_PUBLIC_ANON>' in m[0] else m[0][0]+'<REDACTED>'+m[0][0],line)
 # Longer arbitrary tokens, JWT-like/unquoted data, comments also suppressed.
 line=re.sub(r'--.*$','--<REDACTED>',line)
 line=re.sub(r'\b[A-Za-z0-9_./+\-=]{48,}\b','<REDACTED>',line)
 return line[:500]
def walk(o,path=()):
 if isinstance(o,dict):
  for k,v in o.items():
   # Numeric indices and known JSON schema only; arbitrary names never printed.
   n=k if k in {'static_resources','listeners','filter_chains','filters','typed_config','http_filters','default_source_code','inline_string','inline_code','route_config','virtual_hosts','routes','match','headers','string_match','exact','providers','local_jwks','value'} else '$'
   yield from walk(v,path+(n,))
 elif isinstance(o,list):
  for i,v in enumerate(o):yield from walk(v,path+(str(i),))
 elif isinstance(o,str) and old in o:
  if path[-1] not in ('inline_string','inline_code') or len(o.splitlines())<2:
   yield {'path':'/'.join(path),'count':o.count(old),'context':'non-multiline value redacted'}
  else:
   lines=o.splitlines()
   for i,l in enumerate(lines):
    if old in l:
     yield {'path':'/'.join(path),'line':i+1,'count':l.count(old),'context':[skeleton(x) for x in lines[max(0,i-1):i+2]]}
for n,p in enumerate(a.config):print(json.dumps({'ordinal':n,'references':list(walk(json.loads(pathlib.Path(p).read_text())))},ensure_ascii=False))
