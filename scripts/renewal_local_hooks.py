#!/usr/bin/env python3
"""Generic root-local renewal hooks. No host paths, tokens or signer secrets embedded.
Production lifecycle setup is deliberately a separately reviewed local executable.
All network probes are bounded, read-only or empty metrics no-ops. Never prints input.
"""
import ast, base64, copy, hashlib, http.client, json, os, pathlib, re, secrets, shutil, socket, ssl, stat, subprocess, sys, tempfile, time
from pathlib import Path, PurePosixPath
H=lambda b: hashlib.sha256(b).hexdigest()
HEX=re.compile(r'[0-9a-f]{64}\Z'); NAME=re.compile(r'[A-Za-z0-9_.-]{1,80}\Z')
JWT=re.compile(rb'[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\Z')

def need(ok):
    if not ok: raise ValueError('validation failed')
def safe_path(p):
    p=Path(p); need(p.is_absolute() and '..' not in p.parts); return p
def regular(p,private=False,root_owned=True):
    p=safe_path(p); s=p.lstat(); need(stat.S_ISREG(s.st_mode)); need(not root_owned or s.st_uid==0)
    need(not private or s.st_mode&0o077==0); need(s.st_mode&0o022==0); return p
def private_dir(p,root_owned=True):
    p=safe_path(p); s=p.lstat(); need(stat.S_ISDIR(s.st_mode) and s.st_mode&0o077==0); need(not root_owned or s.st_uid==0); return p
def load(p): return json.loads(regular(p,True).read_bytes())
def write_new(p,b):
    fd=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,'wb') as f: f.write(b);f.flush();os.fsync(f.fileno())
def write_json(p,d):write_new(p,(json.dumps(d,sort_keys=True,separators=(',',':'))+'\n').encode())
def claims(k):
    k=k.strip();need(JWT.fullmatch(k));seg=k.split(b'.')[1];c=json.loads(base64.urlsafe_b64decode(seg+b'='*(-len(seg)%4)))
    need(c.get('role')=='anon' and type(c.get('exp')) is int);return c
def sha_file(p):return H(p.read_bytes())
def read_key(p):
    b=regular(p,True).read_bytes();claims(b);return b

def local_file(root,rel):
    q=PurePosixPath(rel); need(q.parts and not q.is_absolute() and not {'.','..'}&set(q.parts));p=root
    for part in q.parts:
        p=p/part;need(not p.is_symlink())
    need(p.is_file());return p

def manifest(w):
    w=safe_path(w);need(w.is_dir() and not w.is_symlink()); raw=local_file(w,'manifest.json').read_bytes();m=json.loads(raw)
    need(isinstance(m,list) and m);d={}
    for e in m:
        p=e['path'];need(p.startswith('/') and p not in d and HEX.fullmatch(e['sha256']) and type(e['bytes']) is int)
        b=local_file(w/'served',p[1:]).read_bytes();need(H(b)==e['sha256'] and len(b)==e['bytes']);d[p]=e
    return raw,m,d

def source_digest(s):
    s=safe_path(s);need(s.is_dir() and not s.is_symlink()); rows=[]
    for p in sorted(s.rglob('*')):
        rel=p.relative_to(s).as_posix();st=p.lstat()
        if stat.S_ISLNK(st.st_mode):
            target=p.resolve(strict=True);need(s.resolve() in target.parents and target.is_file());rows.append([rel,'link',os.readlink(p),sha_file(target)])
        elif stat.S_ISREG(st.st_mode):rows.append([rel,'file',sha_file(p),st.st_size])
        elif stat.S_ISDIR(st.st_mode):rows.append([rel,'dir'])
        else:raise ValueError('unsupported source entry')
    need(rows);return H(json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode())

def pointer_value(src,name):
    tree=ast.parse(src.read_bytes());hits=[n.value for n in tree.body if isinstance(n,ast.Assign) and len(n.targets)==1 and isinstance(n.targets[0],ast.Name) and n.targets[0].id==name]
    need(len(hits)==1);v=hits[0]
    if isinstance(v,ast.Call):need(isinstance(v.func,ast.Name) and v.func.id=='Path' and len(v.args)==1 and not v.keywords);v=v.args[0]
    need(isinstance(v,ast.Constant) and isinstance(v.value,str));return safe_path(v.value).resolve(strict=True)

def stage_web(oldw,neww,oldkey,newkey,expected_sha):
    oldw,neww=safe_path(oldw),safe_path(neww);need(not neww.exists() and not neww.is_symlink() and oldw!=neww and oldw not in neww.parents)
    ok,nk=oldkey.strip(),newkey.strip();oc,nc=claims(ok),claims(nk);need(ok!=nk and nc['exp']>oc['exp']);need(all(oc.get(k)==nc.get(k) for k in ('iss','aud','role')))
    raw,m,d=manifest(oldw);need(H(raw)==expected_sha);nm=copy.deepcopy(m);nd={e['path']:e for e in nm};changes={}
    # Copy only after every listed source asset verifies. Forbid hidden/special/symlink content in W.
    for p in oldw.rglob('*'):
        need(not p.is_symlink() and (p.is_dir() or p.is_file()))
        if p.is_file() and p.relative_to(oldw).parts[:1]==('served',):need('/'+p.relative_to(oldw/'served').as_posix() in d)
        if p.is_file() and p.relative_to(oldw).parts[:1]!=('served',) and p.relative_to(oldw).as_posix()!='manifest.json':need(ok not in p.read_bytes() and nk not in p.read_bytes())
    for p,e in d.items():
        b=local_file(oldw/'served',p[1:]).read_bytes();need(nk not in b)
        if ok in b:
            n=b.replace(ok,nk);need(n.replace(nk,ok)==b and ok not in n);changes[p]=(n,b.count(ok));nd[p].update(sha256=H(n),bytes=len(n))
    need('/index.html' in changes and len(changes)>0)
    with tempfile.TemporaryDirectory(prefix='.renewal-web-',dir=neww.parent) as temp:
        q=Path(temp)/'candidate';shutil.copytree(oldw,q)
        for p,(n,_) in changes.items():local_file(q/'served',p[1:]).write_bytes(n)
        nr=json.dumps(nm,ensure_ascii=False,separators=(',',':')).encode();local_file(q,'manifest.json').write_bytes(nr)
        rr,_,dd=manifest(q);need(rr==nr and set(dd)==set(d));need({p for p in d if d[p]!=dd[p]}==set(changes))
        verify_web_delta(oldw,q,ok,nk,expected_sha,H(nr));os.rename(q,neww)
    return H(nr),len(changes),sum(x[1] for x in changes.values())

def verify_web_delta(oldw,neww,oldkey,newkey,oldsha,newsha):
    oldraw,om,od=manifest(oldw);newraw,nm,nd=manifest(neww);need(H(oldraw)==oldsha and H(newraw)==newsha and [e['path'] for e in om]==[e['path'] for e in nm]);o,n=oldkey.strip(),newkey.strip();count=0
    for p,e in od.items():
        a=local_file(oldw/'served',p[1:]).read_bytes();b=local_file(neww/'served',p[1:]).read_bytes();need(n not in a and b==a.replace(o,n));need({k:v for k,v in e.items() if k not in ('sha256','bytes')}=={k:v for k,v in nd[p].items() if k not in ('sha256','bytes')});count+=a.count(o)
    need(count>0)
    # Check all extras including files outside served, preserving exact bytes.
    def extras(w):
        r={}
        for p in w.rglob('*'):
            need(not p.is_symlink() and (p.is_file() or p.is_dir()));rel=p.relative_to(w)
            if p.is_file() and rel.parts[0]!='served' and rel.as_posix()!='manifest.json':r[rel.as_posix()]=sha_file(p)
            if p.is_file() and rel.parts[0]=='served':need('/'+p.relative_to(w/'served').as_posix() in (od if w==oldw else nd))
        return r
    need(extras(oldw)==extras(neww))

class UnixHTTP(http.client.HTTPConnection):
    def __init__(self,path,host,timeout=12):super().__init__(host,timeout=timeout);self.sockpath=str(path)
    def connect(self):self.sock=socket.socket(socket.AF_UNIX,socket.SOCK_STREAM);self.sock.settimeout(self.timeout);self.sock.connect(self.sockpath)

def request(host,path,key=None,body=None,unix=None,timeout=12):
    need(path.startswith('/') and '\r' not in path and '\n' not in path)
    c=UnixHTTP(unix,host,timeout) if unix else http.client.HTTPSConnection(host,timeout=timeout,context=ssl.create_default_context())
    hd={'Host':host,'Origin':'https://'+host,'Connection':'close','Accept':'application/json'}
    if key:hd.update(apikey=key.decode().strip(),Authorization='Bearer '+key.decode().strip())
    if body is not None:hd['Content-Type']='application/json';body=json.dumps(body,separators=(',',':')).encode()
    try:
        c.request('POST' if body is not None else 'GET',path,body=body,headers=hd);r=c.getresponse();raw=r.read(4*1024*1024+1);need(len(raw)<=4*1024*1024);return r.status,raw
    finally:c.close()

def public_read(host,key,paths,unix=None):
    for p in (paths['listing'],paths['category'],paths['auth']):
        status,b=request(host,p,key,unix=unix);need(status==200);json.loads(b)
    # Confirm public anon cannot obtain privileged data. No response body logged.
    status,_=request(host,paths['admin_auth'],key,unix=unix);need(status in (401,403))

def metrics_protected(host,key,paths,unix=None):
    body={'p_events':[],'p_visitor':None,'p_source':paths['sources'][host]}
    for delay in (0,3,8,15):
        if delay:time.sleep(delay)
        status,b=request(host,paths['metrics_batch'],key,body,unix)
        if status!=429:break
    need(status==200 and json.loads(b)=={'accepted':0})
    for p in paths['metrics_denials']:
        status,_=request(host,p,key,{},unix);need(status in (401,403))

def check_exact_web(host,w,key):
    st,b=request(host,'/',None);need(st==200 and b==local_file(w/'served','index.html').read_bytes() and key.strip() in b)

def checked_exec(argv,timeout=120,result=False):
    need(isinstance(argv,list) and argv and all(isinstance(x,str) and '\0' not in x for x in argv));exe=regular(argv[0]);need(os.access(exe,os.X_OK))
    r=subprocess.run(argv,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE if result else subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=timeout);need(r.returncode==0)
    if result:need(len(r.stdout)<=32768);return json.loads(r.stdout)

def pin_helper(row):
    need(set(row)=={'path','sha256'} and HEX.fullmatch(row['sha256']));p=regular(row['path']);need(sha_file(p)==row['sha256']);return str(p)
def path_map(old,new,kind):
    oldp=old['sockets'];newp=new['sockets'];need(set(oldp)==set(newp));out={}
    for role in oldp:
        a,b=oldp[role],newp[role];need(set(a)==set(b)=={'host','normal','front'})
        if a[kind] is None:need(b[kind] is None);continue
        need(isinstance(a[kind],str) and isinstance(b[kind],str) and a[kind]!=b[kind]);out[a[kind]]=b[kind]
    need(len(set(out.values()))==len(out));return out

def gen_runtime(old,g,runtime_root):
    need(NAME.fullmatch(g));root=safe_path(runtime_root)/g;need(not root.exists() and not root.is_symlink());sockets={};short='r'+g[-10:];parents={x:f'd{i}' for i,x in enumerate(sorted({str(PurePosixPath(v['host']).parent) for v in old['sockets'].values()}))}
    for role,entry in old['sockets'].items():
        need(re.fullmatch(r'[a-z_]{1,32}',role));host=root/parents[str(PurePosixPath(entry['host']).parent)]/(short+'-'+role+'.sock');need(len(str(host).encode())<104)
        row={'host':str(host)}
        for kind in ('normal','front'):
            oldp=entry[kind];row[kind]=str(PurePosixPath(oldp).parent/(short+'-'+role+'.sock')) if oldp is not None else None
            if row[kind]:need(len(row[kind].encode())<104 and PurePosixPath(row[kind]).name==host.name)
        sockets[role]=row
    return {'generation':g,'sockets':sockets,'normal_container':'renew-'+g+'-n','front_container':'renew-'+g+'-f','gate_unit':'renew-'+g+'-gate.service'}

def run_main(c,step,args):
    # Host-local config is trusted, with fixed root-owned helper digests and commands.
    reg=private_dir(c['registry_dir']);rreg=private_dir(c['runtime_registry_dir']);genroot=private_dir(c['generations_dir']);F=regular(c['pointer_file']);K=regular(c['key_file']);hosts=c['hosts'];need(len(hosts)==2 and len(set(hosts))==2)
    def m(g):need(NAME.fullmatch(g));return load(reg/(g+'.json'))
    def rr(g):need(NAME.fullmatch(g));return load(rreg/(g+'.json'))
    def src():return source_digest(pointer_value(F,c['source_variable']))
    def activew():return pointer_value(F,c['web_variable'])
    def proof_gateway(g,api):
        mm=m(g);rt=rr(g);need(mm['api_target']==api and rt['generation']==g)
        for f,k in [('normal_config','normal_sha'),('front_config','front_sha'),('gate_launcher','gate_sha')]:need(sha_file(regular(mm[f]))==mm[k])
        for role,e in rt['sockets'].items():
            st=safe_path(e['host']).lstat();owner=c['socket_owners'][role];need(stat.S_ISSOCK(st.st_mode) and st.st_uid==owner['uid'] and st.st_gid==owner['gid'] and stat.S_IMODE(st.st_mode)==owner['mode'])
        x=checked_exec([*c['commands']['gateway_health'],str(reg/(g+'.json')),str(rreg/(g+'.json'))],result=True);need(x.get('checks') and {'config_hashes_loaded','gate_healthy','normal_healthy','front_healthy'}<=set(x['checks']) and x.get('ok') is True)
    def emit(cs):print(json.dumps({'ok':True,'checks':sorted(cs)}))
    if step=='artifacts':
        need(len(args)==1);raw,_,_=manifest(Path(args[0]));print(json.dumps({'web_sha':H(raw),'source_sha':src(),'checks':['web_manifest_exact','source_manifest_exact']}));return
    if step=='gateway_health':
        need(len(args)==2);proof_gateway(*args);emit({'config_hashes_loaded','gate_healthy','normal_healthy','front_healthy'});return
    need(len(args)==2);J,T=map(safe_path,args);j,t=load(J),load(T);need(j['run']==t['run'] and j['old']==t['old_snapshot']);old=j['old'];oldg=old['generation'];om=m(oldg);ort=rr(oldg);ow=Path(t['old_web']);need(src()==old['source_sha']);oldkey=read_key(om['key_backup']);paths=c['paths']
    if step=='stage':
        need(j['phase']=='captured' and activew()==ow and H(manifest(ow)[0])==old['web_sha'] and H(K.read_bytes())==old['key_sha'])
        proof_gateway(oldg,t['old_api']);need(len(list(reg.glob('*.json')))<c['max_registered_generations'])
        g='g'+j['run'];base=genroot/g;base.mkdir(mode=0o700);rt=gen_runtime(ort,g,c['runtime_root']);newkey=base/'anon.jwt';checked_exec([*c['commands']['signer'],str(newkey)],timeout=30);kb=read_key(newkey);oc,nc=claims(oldkey),claims(kb);need(nc['exp']>oc['exp']>int(time.time()) and all(oc.get(k)==nc.get(k) for k in ('iss','aud','role')))
        plan=base/'plan.json';write_json(plan,{k:{'sockets':path_map(ort,rt,k)} for k in ('normal','front')});normal=base/'normal-candidate.private.json';front=base/'front-candidate.private.json';gdir=safe_path(c['gate_launchers_dir']);gst=gdir.lstat();need(stat.S_ISDIR(gst.st_mode) and gst.st_uid==0 and gst.st_mode&0o022==0 and gdir==Path(om['gate_launcher']).parent);gate=gdir/('renew-'+g+'.py');python=c['python'];regular(python)
        checked_exec([python,pin_helper(c['helpers']['overlap']),'--normal-input',om['normal_config'],'--normal-sha256',om['normal_sha'],'--front-input',om['front_config'],'--front-sha256',om['front_sha'],'--old-key-file',om['key_backup'],'--new-key-file',str(newkey),'--plan',str(plan),'--output-dir',str(base)])
        checked_exec([python,pin_helper(c['helpers']['gate']),'--input',om['gate_launcher'],'--input-sha256',om['gate_sha'],'--output',str(gate),'--old-socket',ort['sockets']['metrics']['host'],'--new-socket',rt['sockets']['metrics']['host'],'--old-upstream',ort['sockets']['normal_internal']['host'],'--new-upstream',rt['sockets']['normal_internal']['host']]);os.chown(gate,0,c['gate_gid']);os.chmod(gate,0o640)
        nw=base/'web';wh,_,_=stage_web(ow,nw,oldkey,kb,old['web_sha']);mm={'generation':g,'api_target':rt['sockets']['front_public']['host'],'normal_config':str(normal),'front_config':str(front),'gate_launcher':str(gate),'key_backup':str(newkey),'previous_expires':oc['exp'],'normal_sha':sha_file(normal),'front_sha':sha_file(front),'gate_sha':sha_file(gate),'key_sha':H(kb)}
        # Descriptor paths exist BEFORE launch. Health hook independently proves exact loaded files.
        write_json(reg/(g+'.json'),mm);write_json(rreg/(g+'.json'),rt)
        checked_exec([*c['commands']['gateway_start'],str(reg/(g+'.json')),str(rreg/(g+'.json'))],timeout=180)
        proof_gateway(g,mm['api_target']);proof_gateway(oldg,om['api_target']);need(src()==old['source_sha'] and activew()==ow);print(json.dumps({'generation':g,'candidate_web':str(nw)}));return
    cand=j['candidate'];g=cand['generation'];cm=m(g);nw=Path(t['candidate_web']);nk=read_key(cm['key_backup'])
    if step=='verify_private':
        need(j['phase']=='staged_only');verify_web_delta(ow,nw,oldkey,nk,old['web_sha'],cand['web_sha']);proof_gateway(oldg,t['old_api']);proof_gateway(g,t['candidate_api'])
        # Local socket probes executed by a trusted worker that drops to the exact web-service UID/GID.
        x=checked_exec([*c['commands']['private_probe'],str(J),str(T),str(reg/(oldg+'.json')),str(reg/(g+'.json')),str(rreg/(g+'.json'))],timeout=180,result=True)
        required={'old_public_listings','new_public_listings','old_category_listings','new_category_listings','old_auth','new_auth','old_metrics_empty','new_metrics_empty','metrics_alias_denied','anon_upload_denied','authenticated_upload_timeout','normal_timeout'};need(x.get('ok') is True and required<=set(x['checks']));need(claims(nk)['exp']==cand['expires'] and claims(oldkey)['exp']==cand['previous_expires']);need(src()==old['source_sha']);emit(required|{'key_expiry','exact_web_delta','source_unchanged','old_stack_unchanged'});return
    if step=='verify_public_api':
        need(j['phase']=='switch_api' and activew()==ow and H(K.read_bytes())==old['key_sha']);need(Path(c['api_link']).resolve(strict=True)==Path(t['candidate_api']).resolve(strict=True));proof_gateway(g,t['candidate_api']);proof_gateway(oldg,t['old_api'])
        for h in hosts:public_read(h,oldkey,paths);public_read(h,nk,paths)
        emit({'both_keys_public','old_stack_retained'});return
    if step=='restart_display':
        need(j['phase'] in ('restart_display','rollback_web_key'));unit=c['display_unit'];need(re.fullmatch(r'[A-Za-z0-9_.@-]+\.service',unit));checked_exec([c['systemctl'],'restart',unit],timeout=60);checked_exec([c['systemctl'],'is-active','--quiet',unit],timeout=15);emit({'display_only'});return
    if step=='verify_public':
        need(j['phase']=='verify_public' and activew()==nw and H(K.read_bytes())==cand['key_sha']);verify_web_delta(ow,nw,oldkey,nk,old['web_sha'],cand['web_sha']);proof_gateway(g,t['candidate_api']);proof_gateway(oldg,t['old_api']);need(claims(oldkey)['exp']>int(time.time()))
        for h in hosts:check_exact_web(h,nw,nk);public_read(h,nk,paths);public_read(h,oldkey,paths);metrics_protected(h,nk,paths)
        emit({'ir_listing','com_listing','ir_category','com_category','ir_auth','com_auth','ir_web_exact','com_web_exact','new_key_exact','old_key_overlap','source_unchanged','analytics_protected','old_stack_retained'});return
    if step in ('verify_old_web','verify_old_public'):
        need(activew()==ow and H(K.read_bytes())==old['key_sha']);need(claims(oldkey)['exp']>int(time.time()))
        for h in hosts:check_exact_web(h,ow,oldkey);public_read(h,oldkey,paths)
        cs={'old_web_exact','old_key_exact','old_listing','old_category','old_auth','source_unchanged'}
        if step=='verify_old_public':need(Path(c['api_link']).resolve(strict=True)==Path(t['old_api']).resolve(strict=True));proof_gateway(oldg,t['old_api']);cs|={'old_api_link','ir_ok','com_ok'}
        emit(cs);return
    if step=='commit_state':
        need(j['phase']=='commit_state' and activew()==nw and H(K.read_bytes())==cand['key_sha']);proof_gateway(g,t['candidate_api']);need(Path(c['api_link']).resolve(strict=True)==Path(t['candidate_api']).resolve(strict=True));emit({'generation_state_exact'});return
    if step=='retain':
        proof_gateway(oldg,t['old_api'])
        if j['phase']=='rolled_back':
            # A failed candidate may have stopped itself; retain its immutable
            # artifacts/registry for inspection, not a claim its socket is healthy.
            for f,k in [('normal_config','normal_sha'),('front_config','front_sha'),('gate_launcher','gate_sha'),('key_backup','key_sha')]:need(sha_file(regular(cm[f]))==cm[k])
            need(H(manifest(nw)[0])==cand['web_sha']);rr(g)
        else:proof_gateway(g,t['candidate_api'])
        emit({'old_stack_retained','candidate_retained'});return
    raise ValueError('unknown hook')

def main():
    os.umask(0o077);need(os.geteuid()==0);need(len(sys.argv)>=3);c=load(os.environ['PELAK_RENEWAL_HOOK_CONFIG']);run_main(c,sys.argv[1],sys.argv[2:])
if __name__=='__main__':
    try:main()
    except Exception:print('{"ok":false,"checks":[]}');sys.exit(2)
