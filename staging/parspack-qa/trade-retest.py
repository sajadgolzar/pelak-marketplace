#!/usr/bin/env python3
"""Private QA only: diagnose reference taxonomy and retry exact synthetic failures.
Requires byte-identical previously validated all-category QA helper.
--seed-and-retest populates an entirely empty reference-only table from repository
migration, atomically, refuses partial/conflicting rows, then retries exact fixtures.
Without that switch performs guard + read-only catalog/failed-draft diagnosis.
"""
import argparse, hashlib, json, pathlib, re, runpy, sys, time, urllib.parse
ROOT=pathlib.Path('/opt/pelak-qa-20261223')
BASE_SHA='bd408e0e7663809dcceac666fd151f6ef34e09daaee9f0802b5b67ea24d5a33b'
SOURCE_BLOB='0e073b6bf4a2043184a5519972f626cc234b3384'
RUN='xgfbogbxhg'
SEED=[('grocery', 'retail', False), ('clothes', 'retail', False), ('homegoods', 'retail', False), ('furniture', 'retail', False), ('jewelry', 'retail', True), ('electronics', 'retail', False), ('stationery', 'retail', False), ('flowers', 'retail', False), ('wholesale', 'retail', False), ('onlineshop', 'retail', False), ('restaurant', 'food', False), ('cafe', 'food', False), ('bakery', 'food', False), ('localfood', 'food', False), ('butcher', 'food', False), ('fruit', 'food', False), ('contractor', 'building', False), ('decor', 'building', False), ('plumber', 'building', False), ('electrician', 'building', False), ('hvac', 'building', False), ('locksmith', 'building', False), ('carpenter', 'building', False), ('cleaning', 'building', False), ('appliance', 'building', False), ('gardening', 'building', False), ('autocare', 'vehicle', False), ('inspection', 'vehicle', False), ('carwash', 'vehicle', False), ('tire', 'vehicle', False), ('logistics', 'vehicle', False), ('courier', 'vehicle', False), ('parking', 'vehicle', False), ('rental', 'vehicle', True), ('salon', 'personal', False), ('tailor', 'personal', False), ('laundry', 'personal', False), ('petcare', 'personal', False), ('personalcare', 'personal', True), ('homecare', 'personal', True), ('language', 'training', False), ('tutoring', 'training', False), ('skills', 'training', False), ('driving', 'training', True), ('kids', 'training', True), ('music', 'training', False), ('art', 'training', False), ('handicrafts', 'crafts', False), ('handwoven', 'crafts', False), ('pottery', 'crafts', False), ('woodcraft', 'crafts', False), ('localcraft', 'crafts', False), ('craftshop', 'crafts', False), ('web', 'digital', False), ('it', 'digital', False), ('graphic', 'digital', False), ('photography', 'digital', False), ('print', 'digital', False), ('content', 'digital', False), ('clinic', 'wellbeing', True), ('dental', 'wellbeing', True), ('pharmacy', 'wellbeing', True), ('rehab', 'wellbeing', True), ('therapy', 'wellbeing', True), ('vet', 'wellbeing', True), ('gym', 'wellbeing', True), ('legal', 'professional', True), ('accounting', 'professional', False), ('insurance', 'professional', True), ('finance', 'professional', True), ('translation', 'professional', False), ('consulting', 'professional', False), ('engineering', 'professional', False), ('agency', 'tourism', True), ('guide', 'tourism', True), ('event', 'tourism', False), ('venue', 'tourism', True), ('recreation', 'tourism', False), ('metal', 'industry', False), ('machinery', 'industry', False), ('manufacturing', 'industry', False), ('textile', 'industry', False), ('wood', 'industry', False), ('agriculture', 'agri', False), ('greenhouse', 'agri', False), ('livestock', 'agri', True), ('fishery', 'agri', True), ('agritools', 'agri', False), ('realestate', 'estate', True), ('propertymanage', 'estate', False), ('survey', 'estate', True), ('homefood', 'homebusiness', False), ('homecraft', 'homebusiness', False), ('freelance', 'homebusiness', False), ('repair-home', 'homebusiness', False), ('cooperative', 'community', True), ('repair-other', 'community', False), ('other', 'community', True)]

def fail(s):raise RuntimeError(s)
def need(x,label):
 if not x:fail(label)
def error(r):
 """Only approved short messages, SQLSTATE and HTTP status; never details/hint."""
 try:j=r.json()
 except Exception:j={}
 if not isinstance(j,dict):j={}
 code=str(j.get('code',''))
 if not re.fullmatch('[A-Z0-9]{5}',code):code='unknown'
 msg=str(j.get('message',''))
 approved={
 'Choose a valid trade':'Choose a valid trade',
 'A valid job profile is required':'A valid job profile is required',
 'A valid service profile is required':'A valid service profile is required',
 'Service details required':'Service details required',
 'PELAK_VERIFIED_IR_PHONE_REQUIRED':'PELAK_VERIFIED_IR_PHONE_REQUIRED',
 'This trade needs separate verification':'This trade needs separate verification',
 'Regulated service needs separate verification':'Regulated service needs separate verification',
 'Draft is unavailable':'Draft is unavailable',
 'Storefront is unavailable':'Storefront is unavailable'
 }
 label=approved.get(msg)
 if not label and code=='23503' and 'pelak_storefront_drafts_trade_key_fkey' in msg:label='Storefront trade reference missing (foreign key)'
 return {'http':r.code,'code':code,'message':label or 'unrecognized (redacted)'}
def main():
 ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--base',default='all-category-qa.py');ap.add_argument('--run',default=RUN);ap.add_argument('--seed-and-retest',action='store_true');ap.add_argument('--plan',action='store_true');a=ap.parse_args()
 need(re.fullmatch('[a-z]{10}',a.run),'Invalid run marker')
 seed=sorted(tuple(x) for x in SEED);need(len(seed)==len({x[0] for x in seed}) and ('electrician','building',False) in seed,'Reference seed invalid')
 if a.plan:
  print(json.dumps({'offline_plan':True,'catalog_seed_rows':len(seed),'source_git_blob':SOURCE_BLOB,'fixture_run':a.run}));return
 need(pathlib.Path.cwd().resolve()==ROOT and ROOT.is_dir() and not ROOT.is_symlink(),'Wrong cwd: refuses to run')
 need(re.fullmatch(r'[a-zA-Z0-9_.-]+\.py',a.base),'Invalid helper filename')
 helper=ROOT/a.base;need(helper.resolve()==helper and hashlib.sha256(helper.read_bytes()).hexdigest()==BASE_SHA,'QA helper hash mismatch')
 q=runpy.run_path(str(helper));anon,fixtures,counts,active=q['guard']()
 def sql_json(sql):
  rows=[x.strip() for x in q['query_readonly'](sql) if x.lstrip().startswith(('[','{'))]
  need(len(rows)==1,'Guarded query returned unexpected result');return json.loads(rows[0])
 def catalog():
  return sorted(tuple(x) for x in sql_json("SELECT coalesce(json_agg(json_build_array(trade_key,group_key,manual_verification_required)),'[]'::json) FROM pelak_category_private.trade_catalog"))
 cat=catalog();expected=set(seed);actual=set(cat)
 print(json.dumps({'catalog_count':len(cat),'expected_count':len(seed),'electrician_present':('electrician','building',False) in actual,'exact_catalog_match':cat==seed,'missing_reference_rows':len(expected-actual),'unexpected_or_conflicting_rows':len(actual-expected)}),flush=True)
 cases={x[0]:x for x in q['CASES'] if x[0] in ('services_offer','services_wanted','jobs')}
 titles={k:'آگهی مصنوعی آزمایشی '+a.run+' '+k.replace('_',' ') for k in cases}
 quoted=','.join("'"+t+"'" for t in titles.values())
 meta=sql_json("SELECT coalesce(json_agg(json_build_object('category',category,'intent',intent,'status',status,'trade_match',CASE WHEN pg_input_is_valid(details,'jsonb') THEN details::jsonb->>'رستهٔ شغلی'='electrician' ELSE false END)),'[]'::json) FROM public.pelak_category_listing_drafts WHERE title IN ("+quoted+")")
 print(json.dumps({'failed_fixture_drafts':meta},ensure_ascii=False),flush=True)
 if not a.seed_and_retest:return
 need(not cat or cat==seed,'Refuses partial/conflicting reference catalog; no modification')
 # Authenticate three existing verified test accounts only (guard already proved exact identity set).
 api=q['API'](anon);actors=[api.account(p,fixtures[p.lstrip('+')]['id']) for p in q['PHONES']]
 staff=actors[-1];ordinary=actors[:2]
 def find_case(label):
  title=titles[label];case=cases[label];_,category,intent,fields,amount,photo=case
  matches=[]
  for actor in ordinary:
   qs=urllib.parse.urlencode({'select':'id,owner_id,category,intent,title,details,status,share_verified_phone','title':'eq.'+title,'owner_id':'eq.'+actor.id})
   rows=q['good'](api.req('/rest/v1/'+q['CATEGORY_TABLE']+'?'+qs,actor=actor),'Find exact previous synthetic draft').json()
   matches += [(actor,x) for x in rows]
  need(len(matches)==1,'Exact synthetic draft missing or ambiguous: '+label)
  actor,d=matches[0]
  need(d['owner_id']==actor.id and d['title']==title and d['category']==category and d['intent']==intent and d['status']=='draft' and json.loads(d['details'])==fields and d['share_verified_phone'] is True,'Exact draft state differs: '+label)
  return actor,d
 old={label:find_case(label) for label in cases}
 if not cat:
  # Demonstrate actual error using only existing exact synthetic draft; no new
  # reservations. Nothing changes when the unsupported trade fails validation.
  for label,(actor,d) in old.items():
   r=api.rpc('pelak_category_draft_submit',{'p_id':q['safe_uuid'](d['id'])},actor)
   need(400<=r.code<500,'Missing-reference test did not reject: '+label)
   q['status'](actor,d['id'],'draft',api)
   print(json.dumps({'pre_seed_failure':label,**error(r)}),flush=True)
  # Only static, non-user reference values extracted verbatim from repo SQL.
  # Acquire lock and recheck emptiness in same transaction, abort on race.
  values=','.join("('%s','%s',%s)"%(k,g,'true' if m else 'false') for k,g,m in seed)
  need(all(re.fullmatch('[a-z0-9-]+',k) and re.fullmatch('[a-z0-9-]+',g) and isinstance(m,bool) for k,g,m in seed),'Unsafe static reference values')
  sql=("BEGIN; LOCK TABLE pelak_category_private.trade_catalog IN SHARE ROW EXCLUSIVE MODE; "
       "DO $$ BEGIN IF EXISTS(SELECT 1 FROM pelak_category_private.trade_catalog) THEN RAISE EXCEPTION 'Catalog is not empty'; END IF; END $$; "
       "INSERT INTO pelak_category_private.trade_catalog(trade_key,group_key,manual_verification_required) VALUES "+values+"; COMMIT;")
  q['cmd'](q['COMPOSE']+['exec','-T','db','psql','-X','--username=postgres','--dbname=postgres','--set=ON_ERROR_STOP=1','--no-psqlrc'],sql.encode())
  need(catalog()==seed,'Seed verification mismatch')
  print(json.dumps({'seeded_reference_rows':len(seed),'exact_repo_match':True,'existing_data_overwritten':False,'schema_or_policy_changed':False}),flush=True)
 else:print(json.dumps({'seeded_reference_rows':0,'exact_repo_match':True}),flush=True)
 outcomes=[]
 def checked(r,label):
  if not 200<=r.code<300:
   print(json.dumps({'step':label,**error(r)}),flush=True);fail(label)
  return r
 for label,(actor,d) in old.items():
  try:
   rid=q['safe_uuid'](d['id']);other=next(x for x in ordinary if x.id!=actor.id)
   checked(api.rpc('pelak_category_draft_submit',{'p_id':rid},actor),label+' submit')
   q['status'](actor,rid,'pending',api)
   q['invisible'](api.rows(q['PUBLIC_TABLE'],rid),'pending still private')
   q['denied'](api.rpc('pelak_category_approve',{'p_id':rid},other),'non-admin publish')
   checked(api.rpc('pelak_category_draft_return',{'p_id':rid},staff),label+' return');q['status'](actor,rid,'returned',api)
   edited=d['title']+' اصلاح'
   checked(api.patch(q['CATEGORY_TABLE'],rid,actor,{'title':edited}),label+' edit')
   checked(api.rpc('pelak_category_draft_submit',{'p_id':rid},actor),label+' resubmit')
   checked(api.rpc('pelak_category_approve',{'p_id':rid},staff),label+' publish')
   q['status'](actor,rid,'approved',api)
   p=q['row'](api.rows(q['PUBLIC_TABLE'],rid),'Read approved synthetic fixture')
   need(p['title']==edited and p['category']==d['category'] and p['intent']==d['intent'] and p['contact_phone']==actor.phone,'Wrong publication data')
   outcomes.append({'path':label,'outcome':'pass'});print('PASS',label,flush=True)
  except Exception as e:outcomes.append({'path':label,'outcome':'fail','reason':type(e).__name__});print('FAIL',label,type(e).__name__,flush=True)
 # Prior business insert failed; verify exact owner slot still empty and create once.
 label='storefront_business';owner,other=ordinary
 try:
  qs=urllib.parse.urlencode({'select':'id','owner_id':'eq.'+owner.id,'category':'eq.business'})
  existing=checked(api.req('/rest/v1/pelak_storefront_drafts?'+qs,actor=owner),'Business slot check').json()
  need(existing==[],'Business slot already occupied; no duplicate insert')
  # Reuse helper's storefront lifecycle, retaining synthetic exact marker.
  q['storefront'].__globals__['RUN']=a.run
  q['storefront'](api,owner,other,staff,'business')
  outcomes.append({'path':label,'outcome':'pass'});print('PASS',label,flush=True)
 except Exception as e:outcomes.append({'path':label,'outcome':'fail','reason':type(e).__name__});print('FAIL',label,type(e).__name__,flush=True)
 print(json.dumps({'run':a.run,'retested':outcomes,'passed':sum(x['outcome']=='pass' for x in outcomes),'failed':sum(x['outcome']=='fail' for x in outcomes),'no_new_category_reservation':True},ensure_ascii=False),flush=True)
 if any(x['outcome']!='pass' for x in outcomes):raise SystemExit(1)
if __name__=='__main__':
 try:main()
 except RuntimeError as e:print('STOP',str(e)[:160],flush=True);raise SystemExit(1)
 except Exception as e:print('STOP',type(e).__name__,flush=True);raise SystemExit(1)
