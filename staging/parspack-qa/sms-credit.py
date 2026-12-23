#!/usr/bin/env python3
"""One-shot private ParsPack SMS transport smoke test. Not end-to-end GoTrue.
Default only reads existing credit. Send requires explicit flag, private tty input,
confirmed sufficient balance, and irreversible duplicate-attempt marker.
Never connects to production application or modifies configuration.
"""
import argparse, decimal, getpass, http.client, json, os, pathlib, re, secrets, stat, sys, time, urllib.parse, warnings
ROOT=pathlib.Path('/opt/pelak-qa-20261223')
ENV=pathlib.Path('/opt/pelak-stage/otp-relay-persistent.env')
MARKER=ROOT/'.real-sms-test-attempted'
KEYS={'IPPANEL_API_KEY','IPPANEL_FROM_NUMBER','IPPANEL_PATTERN_CODE'}
HOST='edge.ippanel.com'
class Guard(Exception): pass
def check(ok,reason):
    if not ok: raise Guard(reason)
def load_keys(path):
    check(not path.is_symlink() and path.is_file(),'wrong_secret_file')
    check(path.stat().st_mode & 0o077 == 0,'secret_file_permissions')
    out={}
    with path.open() as f:
        for line in f:
            k,sep,v=line.partition('=')
            if sep and k.strip() in KEYS:
                k=k.strip(); check(k not in out,'duplicate_env_key')
                v=v.strip()
                if len(v)>1 and v[0] in ('"',"'") and v[-1]==v[0]: v=v[1:-1]
                check(bool(v) and not re.search(r'[\r\n\x00]',v),'invalid_env_value')
                out[k]=v
    check(set(out)==KEYS,'missing_required_env')
    return out
def request(keys,method,path,body=None):
    check(path in ['/v1/api/payment/credit/mine','/v1/api/send'] or (method=='GET' and re.fullmatch(r'/v1/api/report/recipients\?bulk_id=[0-9]+&page=1&per_page=10',path)), 'wrong_provider_path')
    check((method,path) in [('GET','/v1/api/payment/credit/mine'),('POST','/v1/api/send')] or method=='GET','wrong_method')
    conn=http.client.HTTPSConnection(HOST,443,timeout=20)
    try:
        conn.request(method,path,body=json.dumps(body).encode() if body is not None else None,headers={'Authorization':keys['IPPANEL_API_KEY'],'Content-Type':'application/json','Accept':'application/json'})
        r=conn.getresponse(); raw=r.read(1024*1024+1)
        check(len(raw)<1024*1024,'oversized_provider_response')
        data=json.loads(raw)
        check(r.status in range(200,300) and data.get('meta',{}).get('status') is True,'provider_not_accepted')
        return data.get('data')
    finally: conn.close()
def credit(keys):
    d=request(keys,'GET','/v1/api/payment/credit/mine')
    n=decimal.Decimal(str(d['credit']))
    check(n.is_finite() and n>=0,'invalid_credit')
    return n
def normalize(p):
    p=p.strip()
    if re.fullmatch(r'09[0-9]{9}',p):p='+98'+p[1:]
    if re.fullmatch(r'989[0-9]{9}',p):p='+'+p
    check(re.fullmatch(r'\+989[0-9]{9}',p) is not None,'invalid_recipient')
    check(p not in ('+989120000011','+989120000012','+989120000013'),'synthetic_recipient')
    return p
def reserve_marker(path):
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,'w') as f:
        f.write('One send attempted; do not retry, including ambiguous errors.\n');f.flush();os.fsync(f.fileno())
def get_hidden(prompt):
    check(sys.stdin.isatty() and sys.stderr.isatty(),'requires_private_interactive_tty')
    with warnings.catch_warnings():
        warnings.simplefilter('error',getpass.GetPassWarning)
        return getpass.getpass(prompt)
def run():
    p=argparse.ArgumentParser(description=__doc__)
    m=p.add_mutually_exclusive_group();m.add_argument('--credit-only',action='store_true');m.add_argument('--send-once',action='store_true')
    p.add_argument('--minimum-credit',type=decimal.Decimal,help='confirmed sufficient one-message balance, in provider raw units')
    a=p.parse_args()
    check(pathlib.Path.cwd().resolve()==ROOT and ROOT.is_dir() and not ROOT.is_symlink(),'wrong_working_directory')
    if a.send_once:
        check(a.minimum_credit is not None and a.minimum_credit.is_finite() and a.minimum_credit>0,'minimum_credit_required')
        check(not MARKER.exists() and not MARKER.is_symlink(),'prior_send_attempt')
    keys=load_keys(ENV)
    n=credit(keys)
    print('credit_raw_units='+str(n),flush=True)
    if not a.send_once: print('credit_only=true sms_attempted=false');return
    check(n>=a.minimum_credit,'insufficient_existing_credit')
    phone=normalize(get_hidden('Approved own phone (hidden): '))
    check(phone==normalize(get_hidden('Repeat same approved own phone (hidden): ')),'recipient_mismatch')
    check(input('Type SEND ONE EXISTING CREDIT TEST to proceed: ').strip()=='SEND ONE EXISTING CREDIT TEST','not_confirmed')
    code=f'{secrets.randbelow(900000)+100000:06d}'
    reserve_marker(MARKER)
    print('one_send_reserved=true; never retry',flush=True)
    d=request(keys,'POST','/v1/api/send',{'sending_type':'pattern','from_number':keys['IPPANEL_FROM_NUMBER'],'code':keys['IPPANEL_PATTERN_CODE'],'recipients':[phone],'params':{'code':code}})
    ids=d.get('message_outbox_ids') if isinstance(d,dict) else None
    check(isinstance(ids,list) and len(ids)==1 and re.fullmatch('[0-9]+',str(ids[0])),'accepted_but_no_single_report_id')
    print('provider_accepted=true; handset_delivery_not_yet_verified; GoTrue_not_tested',flush=True)
    time.sleep(8)
    try:
        d=request(keys,'GET','/v1/api/report/recipients?bulk_id='+str(ids[0])+'&page=1&per_page=10')
        def statuses(v):
            if isinstance(v,dict):
                if 'message_status' in v: yield str(v['message_status'])
                for k,x in v.items():
                    if k!='message_status':yield from statuses(x)
            elif isinstance(v,list):
                for x in v:yield from statuses(x)
        s=list(statuses(d))
        print('provider_delivery_status='+s[0] if len(s)==1 and s[0] in '01234' else 'provider_delivery_status=unknown')
    except Exception:print('provider_delivery_status=unknown')
    entered=get_hidden('Enter code received on handset (hidden), or Enter to skip: ')
    print('handset_code_matches='+str(secrets.compare_digest(entered,code)).lower() if entered else 'handset_code_matches=not_tested')
    print('GoTrue_not_tested=true; production_unchanged=true')
if __name__=='__main__':
    try: run()
    except Guard as e: print('STOP: '+str(e),file=sys.stderr);sys.exit(1)
    except FileExistsError:print('STOP: duplicate attempt marker',file=sys.stderr);sys.exit(1)
    except BaseException:print('STOP: error (redacted); never retry after reserved marker',file=sys.stderr);sys.exit(1)
