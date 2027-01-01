"""Generic local anon-renewal transaction. Adapter is a trusted, root-provisioned local executable.
No inherent access to keys, network, paths, shell, databases or services. All service-specific work
is implemented by the adapter under owner-approved scope. No raw key is ever passed or printed.
Run with the SAME lock used by site releases; private state directory. See protocol below."""
import argparse,fcntl,json,os,pathlib,re,secrets,stat,subprocess,sys,time
P=argparse.ArgumentParser()
P.add_argument('--adapter',required=True);P.add_argument('--state-dir',required=True);P.add_argument('--lock',required=True)
P.add_argument('--trigger-seconds',type=int,default=14400);P.add_argument('--minimum-seconds',type=int,default=1800)
P.add_argument('--adapter-timeout',type=int,default=180);P.add_argument('--check-only',action='store_true')
a=P.parse_args()
assert os.getuid()==0 and 0<a.minimum_seconds<a.trigger_seconds<=86400 and 30<=a.adapter_timeout<=900
adapter=pathlib.Path(a.adapter);state=pathlib.Path(a.state_dir);lock=pathlib.Path(a.lock)
assert all(p.is_absolute() and not p.is_symlink() for p in (adapter,state,lock))
assert adapter.is_file() and adapter.stat().st_uid==0 and adapter.stat().st_mode&0o022==0 and os.access(adapter,os.X_OK)
assert state.is_dir() and state.stat().st_uid==0 and state.stat().st_mode&0o077==0
journal=state/'rotation-journal.json'
FINGERPRINTS=('key_sha','web_sha','source_sha','normal_sha','front_sha','gate_sha')
def snapshot(x):
 assert isinstance(x,dict) and set(x)==set(FINGERPRINTS)|{'generation','expires','previous_expires','healthy'}
 assert re.fullmatch(r'[A-Za-z0-9_.-]{1,80}',x['generation']) and type(x['expires']) is int and type(x['previous_expires']) is int and x['healthy'] is True
 assert all(re.fullmatch(r'[a-f0-9]{64}',x[k]) for k in FINGERPRINTS)
 return x
def write(j):
 b=(json.dumps(j,sort_keys=True,separators=(',',':'))+'\n').encode()
 tmp=state/('.journal-'+secrets.token_hex(8));fd=os.open(tmp,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
 with os.fdopen(fd,'wb') as f:f.write(b);f.flush();os.fsync(f.fileno())
 os.replace(tmp,journal);d=os.open(state,os.O_RDONLY|os.O_DIRECTORY);os.fsync(d);os.close(d)
def call(step,j=None,checks=None):
 # Adapter receives only operation and journal path; keys/credentials are accessed locally by adapter.
 r=subprocess.run([str(adapter),step,str(journal)],stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=a.adapter_timeout,check=False)
 if r.returncode or len(r.stdout)>32768:raise RuntimeError('adapter '+step+' failed')
 try:x=json.loads(r.stdout)
 except Exception:raise RuntimeError('adapter '+step+' invalid result')
 if step in ('capture','stage'):return snapshot(x)
 assert isinstance(x,dict) and set(x)=={'ok','checks'} and x['ok'] is True and isinstance(x['checks'],list)
 assert all(isinstance(k,str) and re.fullmatch(r'[a-z0-9_]{1,64}',k) for k in x['checks'])
 if checks is not None and not set(checks)<=set(x['checks']):raise RuntimeError('adapter '+step+' incomplete checks')
 return x
private_checks={'old_public_listings','new_public_listings','old_category_listings','new_category_listings','old_auth','new_auth','old_metrics_empty','new_metrics_empty','metrics_alias_denied','anon_upload_denied','authenticated_upload_timeout','normal_timeout','key_expiry','exact_web_delta','source_unchanged','old_stack_unchanged'}
public_checks={'ir_listing','com_listing','ir_category','com_category','ir_auth','com_auth','ir_web_exact','com_web_exact','new_key_exact','old_key_overlap','source_unchanged','analytics_protected','old_stack_retained'}
old_checks={'old_web_exact','old_key_exact','old_listing','old_category','old_auth','source_unchanged'}
def phase(j,p):j['phase']=p;write(j)
def rollback(j):
 # If API-only activation failed before any W/K change, reverting the API FIRST is
 # safer: candidate may reject the old key, and old W/K are still exact. Adapter
 # restore_api independently enforces those old bytes and pointer before reverting.
 # Persist the branch so an interrupted early rollback is idempotent on next run.
 early=j['phase'] in ('switch_api','rollback_api') or j.get('rollback_api_first') is True
 if early:
  j['rollback_api_first']=True
 else:
  # W/K MAY have changed: restore and prove old display through candidate before API.
  phase(j,'rollback_web_key')
  call('restore_web_key',j,{'old_web_link','old_key_file'})
  call('restart_display',j,{'display_only'})
  call('verify_old_web',j,old_checks)
 phase(j,'rollback_api')
 call('restore_api',j,{'old_api_link'})
 call('verify_old_public',j,old_checks|{'old_api_link','ir_ok','com_ok'})
 phase(j,'rolled_back')
 call('retain',j,{'old_stack_retained','candidate_retained'})
 print('ROLLED_BACK; old verified public generation remains live')
def run():
 if journal.exists():
  assert not journal.is_symlink() and journal.stat().st_uid==0 and journal.stat().st_mode&0o077==0
  j=json.loads(journal.read_text())
  if j['phase'] in ('switch_api','switch_web_key','restart_display','verify_public','commit_state','rollback_web_key','rollback_api','rollback_failed'):
   if a.check_only:print('RECOVERY_REQUIRED; no changes');return 2
   try:rollback(j)
   except Exception:
    phase(j,'rollback_failed');raise RuntimeError('rollback needs operator; keep both generations')
   return 2
  if j['phase'] not in ('completed','rolled_back','staged_only','aborted'):
   if a.check_only:print('RECOVERY_REQUIRED; no changes');return 2
   # Never guess whether stage partially created a resource; adapter has run id.
   phase(j,'aborted');print('PREVIOUS_STAGE_ABORTED; candidate retained for inspection');return 2
 # Actual active generation is re-captured every run; old persisted state is not authority.
 # Capture never reads old journal as authority; it inspects active links/config/expiry.
 current=call('capture');now=int(time.time());left=current['expires']-now
 if left>a.trigger_seconds:print('NOT_DUE',left);return 0
 if left<=a.minimum_seconds:raise RuntimeError('insufficient rollback window; operator required')
 if current['previous_expires']>now:raise RuntimeError('previous public key still valid; no key may be discarded')
 if a.check_only:print('DUE',left);return 0
 j={'v':1,'run':secrets.token_hex(10),'phase':'captured','old':current,'candidate':None};write(j)
 try:
  candidate=call('stage',j)
  assert candidate['generation']!=current['generation'] and candidate['key_sha']!=current['key_sha']
  assert candidate['source_sha']==current['source_sha'] and candidate['previous_expires']==current['expires'] and candidate['expires']>current['expires']
  assert all(candidate[k]!=current[k] for k in ('web_sha','normal_sha','front_sha','gate_sha'))
  j['candidate']=candidate;phase(j,'staged_only')
  call('verify_private',j,private_checks)
  assert call('capture')==current,'active generation changed during staging'
  assert current['expires']-int(time.time())>a.minimum_seconds,'rollback time expired'
 except Exception:
  phase(j,'aborted');print('STAGING_ABORTED; no commit attempted, candidate retained; verify active generation');return 2
 try:
  phase(j,'switch_api');call('switch_api',j,{'new_api_link','old_stack_retained','both_keys_public'})
  phase(j,'switch_web_key');call('switch_web_key',j,{'new_web_link','new_key_file','source_unchanged'})
  phase(j,'restart_display');call('restart_display',j,{'display_only'})
  phase(j,'verify_public');call('verify_public',j,public_checks)
  assert call('capture')==candidate,'active capture differs from staged candidate'
  phase(j,'commit_state');call('commit_state',j,{'generation_state_exact'})
  call('retain',j,{'old_stack_retained','candidate_retained'})
  phase(j,'completed');print('COMPLETED',candidate['expires']);return 0
 except Exception:
  try:rollback(j)
  except Exception:
   phase(j,'rollback_failed');raise RuntimeError('rollback needs operator; keep both generations')
  return 2
# Use existing shared lock; no separate competing lock. O_NOFOLLOW and root-only access.
fd=os.open(lock,os.O_RDWR|os.O_CREAT|os.O_NOFOLLOW,0o600)
try:
 st=os.fstat(fd);assert stat.S_ISREG(st.st_mode) and st.st_uid==0 and st.st_mode&0o077==0
 try:fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
 except BlockingIOError:print('BUSY; no changes');sys.exit(0)
 sys.exit(run())
except Exception:
 print('BLOCKED; inspect private journal/adapter, no secrets logged',file=sys.stderr);sys.exit(2)
finally:os.close(fd)
