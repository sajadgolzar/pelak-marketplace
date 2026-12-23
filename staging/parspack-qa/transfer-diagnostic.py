#!/usr/bin/env python3
"""Synthetic-only backup/restore rehearsal, for existing private PELAK QA project.
NO production access, no server or service configuration changes, no network,
no credentials printed, no data sent off-server. Only a fresh random scratch DB
and a private 0700 backup directory are created; QA sources are read-only.
Run from /opt/pelak-qa-20261223 as its existing authorized operator.
"""
import argparse, datetime, hashlib, json, os, pathlib, re, secrets, shutil, subprocess, sys, tarfile
ROOT=pathlib.Path('/opt/pelak-qa-20261223')
PROJECT=ROOT.name
NETWORK=PROJECT+'_isolated'
SERVICES={'db','auth','rest','storage','imgproxy'}
PHONES=('989120000011','989120000012','989120000013')
PORTS={'auth':('9999/tcp','19081'),'rest':('3000/tcp','19082'),'storage':('5000/tcp','19083')}
COMPOSE=['docker','compose','--project-name',PROJECT,'--file',str(ROOT/'compose.json')]
SAFE_EXT={'plpgsql','pgcrypto','uuid-ossp','pg_trgm','pg_stat_statements','citext','btree_gin','btree_gist','unaccent','pg_graphql'}
# No scheduler/queue, vault, global roles, config or production data in restore.
CORE_SCHEMAS={'public','auth','storage','extensions'}
LIMIT=512*1024**2
class Failure(Exception):pass
def ensure(ok,label):
 if not ok: raise Failure(label)
def cmd(args,data=None,out=None,timeout=180,label='command'):
 # stderr is deliberately never displayed, as server errors may contain private values.
 p=subprocess.run(args,input=data,stdout=out if out is not None else subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout,check=False)
 ensure(p.returncode==0,label+' failed (exit '+str(p.returncode)+')')
 return p.stdout if out is None else b''
def ident(v):
 ensure(re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*',v),'Unexpected SQL identifier')
 return '"'+v+'"'
def jsoncmd(args,label):return json.loads(cmd(args,label=label))
def fullhash(p):
 h=hashlib.sha256()
 with p.open('rb') as f:
  for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
 return h.hexdigest()
def write_private(p,content):
 with p.open('xb') as f:f.write(content)
 ensure(p.stat().st_mode&0o077==0,'Private output permissions mismatch')
def guard():
 ensure(pathlib.Path.cwd().resolve()==ROOT and ROOT.is_dir() and not ROOT.is_symlink(),'Wrong cwd: refuses to run')
 conf=ROOT/'compose.json'
 ensure(conf.resolve()==conf and conf.is_file(),'Wrong compose file')
 data=json.loads(conf.read_text())
 ensure(data['name']==PROJECT and set(data['services'])==SERVICES,'Unexpected project')
 ensure(data['networks']['isolated']['internal'] is True and all(s['networks']==['isolated'] for s in data['services'].values()),'Wrong configured network')
 auth=data['services']['auth']['environment']
 ensure(auth['GOTRUE_SMS_TEST_OTP']==','.join(p+':123456' for p in PHONES) and auth['GOTRUE_HOOK_SEND_SMS_ENABLED']=='false' and auth['GOTRUE_SMS_TWILIO_AUTH_TOKEN']=='placeholder','Not known synthetic auth config')
 for svc,s in data['services'].items():
  expected=[] if svc not in PORTS else ['127.0.0.1:'+PORTS[svc][1]+':'+PORTS[svc][0].split('/')[0]]
  ensure(s.get('ports',[])==expected,'Unexpected configured exposed port')
 ensure(jsoncmd(['docker','network','inspect','--format','{{json .Internal}}',NETWORK],'network inspect') is True,'Runtime network not internal')
 ids=cmd(COMPOSE+['ps','-q'],label='compose ps').decode().split()
 ensure(len(ids)==5 and all(re.fullmatch('[a-f0-9]{12,64}',i) for i in ids),'Wrong QA container count')
 found={};media=None
 for i in ids:
  fmt='{{json .Config.Labels}}\n{{json .NetworkSettings.Networks}}\n{{json .NetworkSettings.Ports}}\n{{json .Mounts}}\n{{json .State.Running}}'
  labels,nets,ports,mounts,running=map(json.loads,cmd(['docker','inspect','--format',fmt,i],label='runtime inspect').decode().splitlines())
  svc=labels.get('com.docker.compose.service')
  ensure(labels.get('com.docker.compose.project')==PROJECT and svc in SERVICES and svc not in found and running,'Wrong container label/state')
  ensure(set(nets)=={NETWORK},'Unexpected attached network')
  expected={} if svc not in PORTS else {PORTS[svc][0]:[{'HostIp':'127.0.0.1','HostPort':PORTS[svc][1]}]}
  bindings={k:v for k,v in (ports or {}).items() if v}
  ensure(not bindings or bindings==expected,'Unexpected actual published port')
  found[svc]=i
  for m in mounts:
   if m['Type']=='bind':ensure(pathlib.Path(m['Source']).is_relative_to(ROOT),'Foreign bind mount')
   elif m['Type']=='volume':
    ensure(m.get('Name','').startswith(PROJECT+'_'),'Foreign volume')
    if svc=='storage' and m['Destination']=='/var/lib/storage':
     ensure(m['Name']==PROJECT+'_media','Unexpected media volume')
     media=pathlib.Path(m['Source'])
   else:raise Failure('Foreign mount type')
 ensure(set(found)==SERVICES and media is not None and media.is_absolute(),'QA mount missing')
 volume=jsoncmd(['docker','volume','inspect','--format','{{json .Mountpoint}}',PROJECT+'_media'],'volume inspect')
 ensure(media==pathlib.Path(volume) and media.resolve()==media and media.is_dir(),'QA media path mismatch')
 return found['db'],media

def psql(dbid,dbname,sql,readonly=True):
 ensure(dbname=='postgres' or re.fullmatch(r'pelak_transfer_[a-f0-9]{20}',dbname),'Unsafe DB target')
 if readonly:sql='BEGIN READ ONLY; '+sql+'; COMMIT;'
 else:ensure(dbname!='postgres' or re.fullmatch(r'(?:CREATE DATABASE "pelak_transfer_[a-f0-9]{20}" TEMPLATE template0|DROP DATABASE "pelak_transfer_[a-f0-9]{20}" WITH \(FORCE\))',sql),'Unsafe source operation')
 return cmd(['docker','exec','-i',dbid,'psql','-X','-q','-A','-t','-w','-U','postgres','-d',dbname,'-v','ON_ERROR_STOP=1','-c',sql],label='database check').decode().strip()
def query_json(dbid,dbname,sql):return json.loads(psql(dbid,dbname,sql))
def synthetic_guard(dbid):
 phones=','.join("'"+p+"'" for p in PHONES)
 proof=query_json(dbid,'postgres',"""SELECT json_build_object('total',count(*),'matched',count(*) FILTER(WHERE ltrim(phone,'+') IN ("""+phones+""")),'distinct_phone',count(DISTINCT ltrim(phone,'+'))) FROM auth.users""")
 ensure(proof=={'total':3,'matched':3,'distinct_phone':3},'Unexpected non-fixture account or missing fixture')
def schemas(dbid):
 names=query_json(dbid,'postgres',"""SELECT coalesce(json_agg(nspname ORDER BY nspname),'[]') FROM pg_namespace WHERE nspname IN ('public','auth','storage','extensions') OR nspname LIKE 'pelak\\_%' ESCAPE '\\'""")
 ensure({'public','auth','storage'}.issubset(names) and all(n in CORE_SCHEMAS or re.fullmatch(r'pelak_[a-z0-9_]+',n) for n in names),'Unexpected schema set')
 return names
def table_inventory(dbid,dbname,names):
 ns=','.join("'"+n+"'" for n in names)
 return query_json(dbid,dbname,"SELECT coalesce(json_agg(json_build_array(n.nspname,c.relname) ORDER BY n.nspname,c.relname),'[]') FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind IN ('r','p') AND n.nspname IN ("+ns+")")
def digest_expr(expr):
 # PostgreSQL built-in SHA-256, no returned raw rows.
 return "json_build_object('count',count(*),'sha',encode(sha256(convert_to(coalesce(string_agg(h,',' ORDER BY h),''),'UTF8')),'hex')) FROM (SELECT encode(sha256(convert_to(("+expr+")::text,'UTF8')),'hex') AS h"
def digest_table(dbid,dbname,sch,table,expr='to_jsonb(t)'):
 return query_json(dbid,dbname,'SELECT '+digest_expr(expr)+' FROM '+ident(sch)+'.'+ident(table)+' t) d')
def state(dbid,dbname,names):
 tables=table_inventory(dbid,dbname,names)
 ensure(len(tables)<=300,'Unexpected schema size')
 checks={sch+'.'+tab:digest_table(dbid,dbname,sch,tab) for sch,tab in tables}
 ensure({'auth.users','auth.identities','public.listings','storage.objects','storage.buckets'}.issubset(checks),'Critical table missing')
 # Compare exact account IDs and encrypted password field separately (incl nulls).
 checks['$auth_ids_passwords']=digest_table(dbid,dbname,'auth','users',"json_build_array(t.id,t.encrypted_password)")
 ns=','.join("'"+n+"'" for n in names)
 def digest_catalog(expr,tail):return query_json(dbid,dbname,'SELECT '+digest_expr(expr)+' '+tail+') d')
 checks['$constraints']=digest_catalog("json_build_array(n.nspname,c.conname,c.contype,c.convalidated,pg_get_constraintdef(c.oid,true))","FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname IN ("+ns+")")
 checks['$policies']=digest_catalog("to_jsonb(p)","FROM pg_policies p WHERE schemaname IN ("+ns+")")
 checks['$rls']=digest_catalog("json_build_array(n.nspname,c.relname,c.relrowsecurity,c.relforcerowsecurity,pg_get_userbyid(c.relowner))","FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ("+ns+") AND c.relkind IN ('r','p')")
 return checks

def snapshot_tree(root):
 ensure(root.is_dir(),'Media root not directory')
 manifest={};total=0
 for p in root.rglob('*'):
  ensure(not p.is_symlink(),'Unexpected media symlink')
  if p.is_dir():continue
  ensure(p.is_file(),'Unexpected media file type')
  rel=p.relative_to(root).as_posix()
  n=p.stat().st_size;total+=n
  ensure(total<=LIMIT and len(manifest)<10000,'Synthetic media size guard')
  manifest[rel]=(n,fullhash(p))
 ensure(total>0,'No synthetic media found')
 return manifest

def media_backup(media,work):
 before=snapshot_tree(media)
 archive=work/'media.tar.gz'
 with archive.open('xb') as fd:
  with tarfile.open(fileobj=fd,mode='w:gz',compresslevel=3) as tar:
   for name in sorted(before):tar.add(media/name,arcname=name,recursive=False)
 out=work/'restored-media';out.mkdir(mode=0o700)
 with tarfile.open(archive,mode='r:gz') as tar:
  members=tar.getmembers()
  ensure(len(members)==len(before) and {m.name for m in members}==set(before),'Media archive manifest mismatch')
  for m in members:
   ensure(m.isfile() and m.size==before[m.name][0],'Media member mismatch')
   dst=out/m.name
   ensure(dst.resolve().is_relative_to(out),'Media archive path traversal')
   dst.parent.mkdir(parents=True,exist_ok=True)
   with tar.extractfile(m) as r,dst.open('xb') as w:shutil.copyfileobj(r,w)
 after=snapshot_tree(media)
 ensure(before==after,'QA media changed while backing up')
 ensure(before==snapshot_tree(out),'Restored media bytes mismatch')
 return before,archive
def object_links(dbid,dbname,files):
 rows=query_json(dbid,dbname,"SELECT coalesce(json_agg(json_build_object('bucket',bucket_id,'name',name,'version',version,'metadata',metadata)),'[]') FROM storage.objects WHERE NOT coalesce(is_delete_marker,false)")
 matched=0
 for row in rows:
  if not row['bucket'] or not row['name']:continue
  logical=pathlib.PurePosixPath(row['bucket'],row['name']).parts
  if '..' in logical or logical[0]=='/':continue
  candidates=[]
  for file,(size,sha) in files.items():
   parts=pathlib.PurePosixPath(file).parts
   for i in range(len(parts)-len(logical)+1):
    if parts[i:i+len(logical)]!=logical:continue
    tail=parts[i+len(logical):]
    if tail not in [(),(row['version'],)]:continue
    meta=row.get('metadata') or {}
    sz=meta.get('size')
    if sz is not None and str(sz).isdigit() and int(sz)!=size:continue
    candidates.append(file)
  if len(set(candidates))==1:matched+=1
 return {'active_objects':len(rows),'unambiguous_local_file_matches':matched}

def classify_restore_error(stderr,toc):
 # Never disclose raw stderr, SQL statements, records or arbitrary values.
 text=stderr.decode('utf-8','replace')
 result={'category':'unclassified_restore_error'}
 safe=r'([A-Za-z_][A-Za-z0-9_.-]{0,80})'
 patterns=[
  ('missing_schema',r'schema "'+safe+r'" does not exist'),
  ('existing_schema',r'schema "'+safe+r'" already exists'),
  ('missing_relation',r'relation "'+safe+r'" does not exist'),
  ('missing_type',r'type "'+safe+r'" does not exist'),
  ('missing_role',r'role "'+safe+r'" does not exist'),
  ('missing_extension',r'extension "'+safe+r'" is not available'),
  ('extension_not_supported',r'extension "'+safe+r'" is not supported'),
  ('ownership',r'must be owner of (?:relation|table|schema|extension|function) '+safe),
  ('permission_denied',r'permission denied for (?:schema|relation|table|database|function) '+safe),
  ('existing_relation',r'relation "'+safe+r'" already exists'),
  ('missing_column',r'column "'+safe+r'" does not exist'),
  ('missing_function',r'function '+safe+r'\('),
  ('invalid_constraint',r'constraint "'+safe+r'"'),
 ]
 for category,pattern in patterns:
  m=re.search(pattern,text,re.I)
  if m:result={'category':category,'identifier':m.group(1)};break
 else:
  if 'permission denied' in text.lower():result['category']='permission_denied'
  elif 'pg_cron' in text.lower():result['category']='scheduler_dependency'
  elif 'pg_net' in text.lower():result['category']='network_extension_dependency'
  elif 'not supported' in text.lower():result['category']='not_supported'
  elif 'syntax error' in text.lower():result['category']='syntax_error'
  elif 'violates' in text.lower():result['category']='constraint_violation'
  elif 'archive' in text.lower() and ('read' in text.lower() or 'seek' in text.lower()):result['category']='archive_io'
 m=re.search(r'from TOC entry (\d+);',text)
 if m:
  entry=m.group(1);result['toc_entry']=int(entry)
  for line in toc.splitlines():
   if not line.startswith(entry+';'):continue
   # Only parse expected object types + schema/object identifier, not ACL or SQL.
   m2=re.match(r'\d+; \d+ \d+ (TABLE DATA|TABLE|VIEW|MATERIALIZED VIEW|SEQUENCE|SCHEMA|EXTENSION|FUNCTION|PROCEDURE|TYPE|INDEX|CONSTRAINT|FK CONSTRAINT|TRIGGER|POLICY|ROW SECURITY|ACL|COMMENT) (-|[A-Za-z_][A-Za-z0-9_]{0,80}) ([A-Za-z_][A-Za-z0-9_]{0,80})(?:\s|\(|$)',line)
   if m2:result['toc_object']={'kind':m2.group(1),'schema':m2.group(2),'name':m2.group(3)}
   break
 return result
def find_backup():
 candidates=[]
 for folder in ROOT.glob('backup-pelak_transfer_*'):
  if not re.fullmatch(r'backup-pelak_transfer_[a-f0-9]{20}',folder.name):continue
  if not folder.is_dir() or folder.is_symlink() or folder.resolve()!=folder or folder.stat().st_mode&0o077:continue
  archive=folder/'selected-schemas.dump';report=folder/'report.json'
  if not archive.is_file() or archive.is_symlink() or not report.is_file() or report.is_symlink():continue
  if archive.stat().st_mode&0o077 or report.stat().st_mode&0o077:continue
  try:r=json.loads(report.read_text())
  except Exception:continue
  c=r.get('checks',{})
  if r.get('scope')=='synthetic QA only' and r.get('scratch_database_removed') is True and c.get('media_file_roundtrip') is True and c.get('storage_metadata_local_link',{}).get('active_objects')==c.get('storage_metadata_local_link',{}).get('unambiguous_local_file_matches') and c.get('database_archive_bytes')==archive.stat().st_size and 0<archive.stat().st_size<=LIMIT:
   candidates.append((report.stat().st_mtime,archive,r))
 ensure(candidates,'No verified synthetic rehearsal backup found')
 return max(candidates,key=lambda x:x[0])[1:]
def restore_diag(dbid,db,archive):
 ensure(re.fullmatch(r'pelak_transfer_[a-f0-9]{20}',db),'Unsafe restore name')
 ensure(psql(dbid,db,'SELECT current_database()')==db,'Scratch database identity mismatch')
 with archive.open('rb') as f:archive_data=f.read()
 toc=cmd(['docker','exec','-i',dbid,'pg_restore','--list'],data=archive_data,label='archive TOC').decode()
 filtered=[];skipped=0
 for line in toc.splitlines():
  if line.startswith(';') or not line.strip():filtered.append(line);continue
  if re.search(r'\bEXTENSION - ([^\s]+)',line):
   ext=re.search(r'\bEXTENSION - ([^\s]+)',line).group(1).strip('"')
   if ext not in SAFE_EXT:filtered.append('; '+line);skipped+=1;continue
  if re.search(r'\bCOMMENT - EXTENSION (pg_cron|pg_net|supabase_vault)\b',line):filtered.append('; '+line);skipped+=1;continue
  if re.search(r'\bEVENT TRIGGER\b',line):filtered.append('; '+line);skipped+=1;continue
  filtered.append(line)
 # Only remove empty public schema from scratch if the archive actually recreates it.
 public_in_toc=any(re.match(r'\d+; \d+ \d+ SCHEMA - public(?:\s|$)',line) for line in filtered)
 if public_in_toc:psql(dbid,db,'DROP SCHEMA IF EXISTS public',False)
 remote='/tmp/'+db+'.toc'
 contents=('\n'.join(filtered)+'\n').encode()
 cmd(['docker','exec','-i',dbid,'sh','-c','umask 077; set -C; cat > "$1"','restore-list',remote],data=contents,label='private restore list')
 try:
  p=subprocess.run(['docker','exec','-i',dbid,'pg_restore','--exit-on-error','--single-transaction','--no-tablespaces','--dbname='+db,'--username=postgres','--use-list='+remote],input=archive_data,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=300,check=False)
  if p.returncode!=0:return {'success':False,'public_schema_in_toc':public_in_toc,'excluded_nonportable_entries':skipped,'restore_error':classify_restore_error(p.stderr,toc)}
  return {'success':True,'public_schema_in_toc':public_in_toc,'excluded_nonportable_entries':skipped}
 finally:
  cmd(['docker','exec',dbid,'rm','-f','--',remote],label='remove own temporary restore list')
def main():
 ap=argparse.ArgumentParser(description='Diagnostic retry using existing private synthetic backup');ap.add_argument('--plan',action='store_true');args=ap.parse_args()
 if args.plan:
  print('Plan: read previous verified private synthetic archive; fresh scratch DB; sanitized pg_restore error category + safe object only; delete only own scratch DB.');return
 os.umask(0o077)
 dbid,media=guard();synthetic_guard(dbid)
 archive,prev=find_backup();names=schemas(dbid)
 name='pelak_transfer_'+secrets.token_hex(10)
 created=False
 result={'scope':'synthetic QA only','success':False,'source_unchanged':False,'scratch_database_removed':False,
 'existing_backup_bytes':archive.stat().st_size,'prior_media_integrity_passed':True}
 try:
  source=state(dbid,'postgres',names)
  ensure(psql(dbid,'postgres',"SELECT count(*) FROM pg_database WHERE datname='"+name+"'")=='0','Scratch DB name collision')
  psql(dbid,'postgres','CREATE DATABASE '+ident(name)+' TEMPLATE template0',False);created=True
  outcome=restore_diag(dbid,name,archive);result.update(outcome)
  if outcome['success']:
   recovered=state(dbid,name,names)
   diff=[k for k in set(source)|set(recovered) if source.get(k)!=recovered.get(k)]
   result.update({'tables':sum(not k.startswith('$') for k in source),'exact_all_rows_equal':not diff,
    'mismatched_table_or_catalog_count':len(diff),'auth_accounts':source['auth.users']['count'],
    'auth_id_and_password_hash_equal':source['$auth_ids_passwords']==recovered.get('$auth_ids_passwords'),
    'vehicle_rows':source['public.listings']['count'],'storage_objects':source['storage.objects']['count'],
    'storage_metadata_equal':source['storage.objects']==recovered.get('storage.objects'),
    'rls_equal':source['$policies']==recovered.get('$policies') and source['$rls']==recovered.get('$rls'),
    'constraints_equal':source['$constraints']==recovered.get('$constraints')})
   if diff:result['success']=False
  result['source_unchanged']=source==state(dbid,'postgres',names)
  if not result['source_unchanged']:result['success']=False
 except (Failure,subprocess.TimeoutExpired) as e:
  result['success']=False;result['error']=str(e) if isinstance(e,Failure) else 'Timed-out command (private details withheld)'
 except Exception as e:
  result['success']=False;result['error']='Unexpected '+type(e).__name__+' (private details withheld)'
 finally:
  try:
   if created:psql(dbid,'postgres','DROP DATABASE '+ident(name)+' WITH (FORCE)',False)
   result['scratch_database_removed']=psql(dbid,'postgres',"SELECT count(*) FROM pg_database WHERE datname='"+name+"'")=='0'
  except Exception:result['scratch_database_removed']=False;result['success']=False
  print(json.dumps(result,sort_keys=True),flush=True)
 if not result['success']:sys.exit(1)
if __name__=='__main__':main()
