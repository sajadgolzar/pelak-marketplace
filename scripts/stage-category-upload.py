"""Offline staging only, never load/reload/start. Keep derived JSON private (may contain live JWT config).
Read exact current Envoy JSON local, verify SHA, create a NEW root-only candidate file.
Requires reviewed source HCM and existing normal Unix socket path inside the candidate container."""
import argparse, copy, hashlib, json, os, pathlib, re, stat
P=argparse.ArgumentParser()
for k in ('input','input-sha256','output','normal-listener','normal-upstream','front-socket','upload-socket'):P.add_argument('--'+k,required=True)
P.add_argument('--max-body',type=int,default=5242880)
a=P.parse_args()
assert os.getuid()==0 and 0<a.max_body<=5308416
inp=pathlib.Path(a.input);out=pathlib.Path(a.output)
assert inp.is_file() and not inp.is_symlink() and not out.exists() and not out.is_symlink()
assert stat.S_IMODE(inp.stat().st_mode)&0o077==0, 'input must be private'
paths=[a.normal_upstream,a.front_socket,a.upload_socket]
assert all(re.fullmatch(r'/[a-zA-Z0-9_./-]+\.sock',x) and '..' not in pathlib.PurePosixPath(x).parts for x in paths)
assert len(set(paths))==3 and pathlib.PurePosixPath(a.front_socket).parent==pathlib.PurePosixPath(a.upload_socket).parent
assert pathlib.PurePosixPath(a.front_socket).parent!=pathlib.PurePosixPath(a.normal_upstream).parent
raw=inp.read_bytes();assert hashlib.sha256(raw).hexdigest()==a.input_sha256
cfg=json.loads(raw);assert 'dynamic_resources' not in cfg
sr=cfg['static_resources'];old=[l for l in sr['listeners'] if l['name']==a.normal_listener];assert len(old)==1
old=old[0];assert 'pipe' in old['address'] and len(old['filter_chains'])==1
# Normal listener and its sockets are NOT rewritten or included in this bootstrap.
chain=old['filter_chains'][0];assert not chain.get('filter_chain_match') and not chain.get('transport_socket')
net=chain['filters'];assert len(net)==1 and net[0]['name']=='envoy.filters.network.http_connection_manager'
h=copy.deepcopy(net[0]['typed_config'])
assert h['request_timeout']=='30s' and h['stream_idle_timeout']=='30s'
assert not h.get('common_http_protocol_options',{}).get('max_stream_duration') and not h.get('max_stream_duration'), 'review existing absolute stream duration before staging'
assert h.get('normalize_path') is True and h.get('merge_slashes') is False and h.get('path_with_escaped_slashes_action')=='REJECT_REQUEST'
assert 'route_config' in h and 'rds' not in h
R=h['route_config'];vs=R['virtual_hosts'];assert len(vs)==1
v=vs[0];routes=v['routes']
storage=[r for r in routes if r.get('match',{}).get('prefix')=='/storage/v1/' and r.get('route',{}).get('cluster')]
assert len(storage)==1
r=copy.deepcopy(storage[0]);assert r['route'].get('timeout')=='12s' and r['route'].get('prefix_rewrite')
assert not any(k in r['route'] for k in ('retry_policy','request_mirror_policies','weighted_clusters','cluster_header')), 'manual review nonstandard storage route'
assert sum(c.get('name')==r['route']['cluster'] for c in sr['clusters'])==1
U=r'[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}'
EXACT=r'^/storage/v1/object/pelak-category-photos/[a-f0-9-]+/[a-f0-9-]+[.]jpg$'
def match_headers():
 return [{'name':':method','string_match':{'exact':'POST'}},{'name':':path','string_match':{'safe_regex':{'regex':EXACT}}},{'name':'content-length','present_match':True},{'name':'authorization','present_match':True}]
r['match'].setdefault('headers',[]).extend(match_headers())
v['routes']=[r,{'match':{'prefix':'/'},'direct_response':{'status':403}}]
h['request_timeout']='120s';h['stat_prefix']='pelak_category_upload_qa'
fs=h['http_filters'];jwt=[x for x in fs if x['name']=='envoy.filters.http.jwt_authn'];assert len(jwt)==1 and fs[-1]['name']=='envoy.filters.http.router'
providers=jwt[0]['typed_config']['providers'];assert providers
keys=[]
for p in providers.values():
 k=p.get('payload_in_metadata')
 if not k:
  k='pelak_upload_verified';p['payload_in_metadata']=k
 assert re.fullmatch(r'[A-Za-z0-9_.-]{1,80}',k)
 keys.append(k)
keys=sorted(set(keys))
# Do not use unverified request headers as role or identity. Existing auth/Lua and RLS remain.
lua='''function envoy_on_request(h)
 local x=h:headers()
 local p=x:get(":path") or ""
 local len=x:get("content-length")
 local first,second=p:match("^/storage/v1/object/pelak%-category%-photos/([a-f0-9%-]+)/([a-f0-9%-]+)%.jpg$")
 local function uuid(s) if not s or #s~=36 then return false end;local a,b,c,d,e=s:match("^([a-f0-9]+)%-([a-f0-9]+)%-([a-f0-9]+)%-([a-f0-9]+)%-([a-f0-9]+)$");return a and #a==8 and #b==4 and #c==4 and #d==4 and #e==12 end
 if x:get(":method")~="POST" or not uuid(first) or not uuid(second) then h:respond({[":status"]="403"},"Invalid upload path");return end
 if x:getNumValues("content-length")~=1 or not len or not len:match("^[0-9]+$") or tonumber(len)<=0 or tonumber(len)>MAXBODY or x:get("transfer-encoding") then
  h:respond({[":status"]="413"},"Invalid upload size");return end
 local m=h:streamInfo():dynamicMetadata():get("envoy.filters.http.jwt_authn") or {}
 local verified=false
 for _,key in ipairs(KEYS) do local q=m[key];if q and q.role=="authenticated" and type(q.sub)=="string" and #q.sub>0 then verified=true end end
 if not verified then h:respond({[":status"]="403"},"Authenticated upload required");return end
end'''.replace('MAXBODY',str(a.max_body)).replace('KEYS','{'+','.join(json.dumps(k) for k in keys)+'}')
def filt(n,t,b):return {'name':n,'typed_config':{'@type':'type.googleapis.com/'+t,**b}}
fs.insert(-1,filt('envoy.filters.http.lua','envoy.extensions.filters.http.lua.v3.Lua',{'default_source_code':{'inline_string':lua}}))
def listen(n,p,hh):return {'name':n,'address':{'pipe':{'path':p,'mode':384}},'filter_chains':[{'filters':[{'name':'envoy.filters.network.http_connection_manager','typed_config':hh}]}]}
def cluster(n,p):
 return {'name':n,'type':'STATIC','connect_timeout':'1s','load_assignment':{'cluster_name':n,'endpoints':[{'lb_endpoints':[{'endpoint':{'address':{'pipe':{'path':p}}}}]}]}}
normal='pelak_qa_existing_normal';upload='pelak_qa_category_upload'
assert not {normal,upload}&{c['name'] for c in sr['clusters']}
front={'@type':h['@type'],'stat_prefix':'pelak_category_front_qa','skip_xff_append':True,'use_remote_address':False,'generate_request_id':False,'preserve_external_request_id':True,'normalize_path':False,'merge_slashes':False,'path_with_escaped_slashes_action':'KEEP_UNCHANGED','request_timeout':'120s','stream_idle_timeout':'30s','request_headers_timeout':h.get('request_headers_timeout','10s'),'route_config':{'name':'pelak_category_front','virtual_hosts':[{'name':'all','domains':['*'],'routes':[{'match':{'prefix':'/','headers':match_headers()},'route':{'cluster':upload,'timeout':'30s'}},{'match':{'prefix':'/'},'route':{'cluster':normal,'timeout':'30s'}}]}]},'http_filters':[filt('envoy.filters.http.router','envoy.extensions.filters.http.router.v3.Router',{'suppress_envoy_headers':True})]}
# Keep exact existing header and connection limits where present. No buffering.
for k in ('max_request_headers_kb','common_http_protocol_options','http_protocol_options','http2_protocol_options','max_stream_duration','max_requests_per_connection'):
 if k in h:front[k]=copy.deepcopy(h[k])
# Preserve all existing static clusters: JWT/Lua dependencies may reference them.
# No original listener, admin endpoint, new DNS routes or new service configuration.
new=copy.deepcopy(cfg);new.pop('admin',None);new['static_resources']['listeners']=[listen('pelak_category_front_qa',a.front_socket,front),listen('pelak_category_upload_qa',a.upload_socket,h)]
new['static_resources']['clusters']+= [cluster(normal,a.normal_upstream),cluster(upload,a.upload_socket)]
fd=os.open(out,os.O_CREAT|os.O_EXCL|os.O_WRONLY|os.O_NOFOLLOW,0o600)
with os.fdopen(fd,'wb') as f:f.write(json.dumps(new,separators=(',',':')).encode()+b'\n')
print('STAGED ONLY',hashlib.sha256(out.read_bytes()).hexdigest(),'listeners=2 storage route=1 exact category POST, existing cluster count preserved +2 Unix upstreams; no activation')
