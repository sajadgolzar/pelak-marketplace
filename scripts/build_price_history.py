#!/usr/bin/env python3
"""Append-only public price observation archive and deterministic read-only chart assets.
No network calls, no database writes, no synthetic backfill. All observations refer to
published/corroborated Hamrah Mechanic market quotes, not completed transactions.
"""
from collections import defaultdict, Counter
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo
from html import unescape
import argparse, hashlib, json, math, re, tempfile

ROOT=Path(__file__).resolve().parents[1]
TEHRAN=ZoneInfo('Asia/Tehran')
SOURCE='https://www.hamrah-mechanic.com/carprice/'
GROUPS=('domestic','assembled','imported')
DIGITS=str.maketrans('۰۱۲۳۴۵۶۷۸۹','0123456789')
ROW=re.compile(r'<tr><th scope="row">(?P<head>.*?)</th><td>(?P<year>[^<]+)</td><td class="amount">(?P<price>[^<]+)</td><td>(?P<change>[^<]+)</td></tr>')
HEAD=re.compile(r'(?P<name>[^<]*)(?:<small>(?P<trim>[^<]*)</small>)?(?:<small><time [^>]+>[^<]+</time></small>)?')
TABLE=re.compile(r'<tbody>(.*?)</tbody>',re.S)
ARCHIVE=Path('price-history-archive')
OUT=Path('prices/history')
MAX_PRICE=10**13
# Conservative project rules, not official market weights. Index requires >=30-day span,
# >=15 actual comparable days, 10 matched distinct series, 5 models, 2 brands per segment.
GATE={'minSpanDays':30,'minDates':15,'minSeries':10,'minModels':5,'minBrands':2,'maxGapDays':8}
RANGES={7:(4,.80),30:(10,.80),90:(20,.80),180:(30,.80),365:(60,.80)}

def encode(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'),sort_keys=True)+'\n'
def read(p):return json.loads(Path(p).read_text(encoding='utf-8'))
def digest(x):return hashlib.sha256(encode(x).encode()).hexdigest()
def date_s(s):
 d=date.fromisoformat(s)
 if d.isoformat()!=s:raise ValueError('invalid ISO day')
 return d

def timestamp(s):
 d=datetime.fromisoformat(s)
 if d.tzinfo is None:raise ValueError('timestamp missing timezone')
 return d.astimezone(TEHRAN)
def identity(r):return tuple(r[k] for k in ('brand','model','trim','year'))
def series_id(group,b,m,t,y):return group[0]+'-'+hashlib.sha256(encode([group,b,m,t,y]).encode()).hexdigest()[:20]
def checked_snapshot(snapshot):
 if snapshot.get('schema')!=1 or snapshot.get('currency')!='TOMAN' or snapshot.get('source',{}).get('url')!=SOURCE:raise ValueError('unexpected snapshot source or currency')
 rows=snapshot.get('rows'); timestamp(snapshot['fetchedAt'])
 if not isinstance(rows,list) or not rows:raise ValueError('empty snapshot')
 ids=set();identities=set()
 for r in rows:
  i=r['id'];key=identity(r)
  if not isinstance(i,str) or not i or len(i)>100 or i in ids or key in identities:raise ValueError('ambiguous snapshot identity')
  if any(not isinstance(x,str) or len(x)>200 for x in key[:3]) or not key[0] or not key[1] or type(key[3]) is not int or not 1200<=key[3]<=2200:raise ValueError('invalid model identity')
  if type(r['price']) is not int or not 0<r['price']<=MAX_PRICE:raise ValueError('invalid TOMAN price')
  if timestamp(r['updatedAt'])>timestamp(snapshot['fetchedAt'])+timedelta(minutes=5):raise ValueError('future row')
  ids.add(i);identities.add(key)
 return rows

def classify(snapshot,html):
 rows=checked_snapshot(snapshot); mapping={((r['brand']+' '+r['model']).strip(),r['trim'].strip(),str(r['year'])):r for r in rows}
 if len(mapping)!=len(rows):raise ValueError('ambiguous table identity')
 tables=TABLE.findall(html); out={};
 if len(tables)!=3:raise ValueError('expected 3 classified tables')
 for group,body in zip(GROUPS,tables):
  found=ROW.findall(body)
  if len(found)!=len(re.findall(r'<tr\b',body)) or not found:raise ValueError('incomplete documented table')
  for head,year,price,_ in found:
   m=HEAD.fullmatch(head)
   if not m:raise ValueError('invalid row heading')
   k=(unescape(m['name']).strip(),unescape(m['trim'] or '').strip(),year.translate(DIGITS))
   r=mapping.get(k)
   if r is None or r['id'] in out or int(price.translate(DIGITS).replace('٬','').replace(',',''))!=r['price']:raise ValueError('table/snapshot mismatch')
   out[r['id']]=group
 if len(out)!=len(rows):raise ValueError('classified table missing snapshot rows')
 return out

def make_day(snapshot,html,day,ref=None):
 expected=date_s(day); fetched=timestamp(snapshot['fetchedAt']); rows=checked_snapshot(snapshot)
 if fetched.date()!=expected:raise ValueError('snapshot not fetched on source day')
 groups=classify(snapshot,html); fresh=[]; stale=0
 for r in rows:
  if timestamp(r['updatedAt']).date()!=expected:stale+=1;continue
  fresh.append([r['id'],*identity(r),r['price'],r['updatedAt'],groups[r['id']]])
 if not fresh:raise ValueError('no same-day source observations')
 if ref is not None and not re.fullmatch('[a-f0-9]{40}',ref):raise ValueError('bad immutable commit provenance')
 fresh.sort(key=lambda r:r[0])
 return {'schema':1,'currency':'TOMAN','source':SOURCE,'day':day,'fetchedAt':snapshot['fetchedAt'],'snapshotSha256':digest(snapshot),'tableSha256':hashlib.sha256(html.encode()).hexdigest(),'snapshotCommit':ref,'provenance':'published-commit' if ref else 'verified-daily-sync','classified':len(rows),'unclassifiedExcluded':0,'staleExcluded':stale,'rows':fresh}

def make_historical_day(snapshot,classified_snapshot,classified_html,day,ref,classref):
 """Use the current published curated segment table solely for exact source-ID + identity matches.
 Prices and timestamps come exclusively from the historical immutable snapshot commit.
 """
 expected=date_s(day); fetched=timestamp(snapshot['fetchedAt']); rows=checked_snapshot(snapshot)
 if fetched.date()!=expected or not all(re.fullmatch('[a-f0-9]{40}',x) for x in (ref,classref)):raise ValueError('bad historical date/commit')
 categories=classify(classified_snapshot,classified_html); by_id={r['id']:r for r in checked_snapshot(classified_snapshot)}
 fresh=[];stale=unclassified=0
 for r in rows:
  old=by_id.get(r['id'])
  if old is None or identity(old)!=identity(r):unclassified+=1;continue
  if timestamp(r['updatedAt']).date()!=expected:stale+=1;continue
  fresh.append([r['id'],*identity(r),r['price'],r['updatedAt'],categories[r['id']]])
 if not fresh:raise ValueError('no same-day exact classified quotes')
 fresh.sort(key=lambda r:r[0])
 return {'schema':1,'currency':'TOMAN','source':SOURCE,'day':day,'fetchedAt':snapshot['fetchedAt'],'snapshotSha256':digest(snapshot),'tableSha256':hashlib.sha256(classified_html.encode()).hexdigest(),'snapshotCommit':ref,'classificationCommit':classref,'provenance':'published-commit','classified':len(rows)-unclassified,'unclassifiedExcluded':unclassified,'staleExcluded':stale,'rows':fresh}

def atomic(p,data):
 p.parent.mkdir(parents=True,exist_ok=True)
 if p.exists() and p.read_text(encoding='utf-8')==data:return
 with tempfile.NamedTemporaryFile('w',encoding='utf-8',dir=p.parent,delete=False) as f:f.write(data);tmp=Path(f.name)
 tmp.replace(p)

def append_day(root,snapshot,html,day,ref=None):
 doc=make_day(snapshot,html,day,ref); p=root/ARCHIVE/(day+'.json')
 if p.exists():
  old=read(p)
  if old==doc or (old.get('snapshotSha256')==doc['snapshotSha256'] and old.get('tableSha256')==doc['tableSha256'] and old.get('rows')==doc['rows']):return False
  raise ValueError('historical day already exists with different evidence; review rather than overwrite')
 atomic(p,encode(doc));return True

def validated_days(root):
 days=[];seen=set()
 for p in sorted((root/ARCHIVE).glob('????-??-??.json')):
  x=read(p);day=x['day'];d=date_s(day)
  if day in seen or p.stem!=day or x.get('schema')!=1 or x.get('currency')!='TOMAN' or x.get('source')!=SOURCE or timestamp(x['fetchedAt']).date()!=d or not re.fullmatch('[a-f0-9]{64}',x.get('snapshotSha256','')) or not re.fullmatch('[a-f0-9]{64}',x.get('tableSha256','')):raise ValueError('invalid archived provenance '+p.name)
  if x.get('provenance')=='published-commit':
   if not re.fullmatch('[a-f0-9]{40}',x.get('snapshotCommit') or '') or ('classificationCommit' in x and not re.fullmatch('[a-f0-9]{40}',x['classificationCommit'])):raise ValueError('bad archived commit')
  elif x.get('provenance')!='verified-daily-sync' or x.get('snapshotCommit') is not None:raise ValueError('unknown provenance')
  ids=set();keys=set()
  for r in x['rows']:
   if not isinstance(r,list) or len(r)!=8:raise ValueError('invalid archive row')
   i,b,m,t,y,pv,u,g=r;k=(b,m,t,y)
   if not isinstance(i,str) or not i or i in ids or k in keys or g not in GROUPS or any(not isinstance(z,str) for z in (b,m,t)) or not b or not m or type(y) is not int or not 1200<=y<=2200 or type(pv) is not int or not 0<pv<=MAX_PRICE or timestamp(u).date()!=d or timestamp(u)>timestamp(x['fetchedAt'])+timedelta(minutes=5):raise ValueError('invalid dated quote')
   ids.add(i);keys.add(k)
  if not ids or x.get('classified')!=len(ids)+x.get('staleExcluded',-1):raise ValueError('archive count mismatch')
  seen.add(day);days.append(x)
 return days

def review_map(root):
 p=root/ARCHIVE/'reviews.json';x=read(p) if p.exists() else {'schema':1,'decisions':[]}
 if x.get('schema')!=1 or not isinstance(x.get('decisions'),list):raise ValueError('invalid review file')
 out={}
 for r in x['decisions']:
  key=(r['day'],r['series']);date_s(r['day']);date_s(r['checked'])
  if key in out or not re.fullmatch('[dai]-[a-f0-9]{20}',r['series']) or r['decision'] not in ('accept','exclude','replace') or not isinstance(r['reason'],str) or not 8<=len(r['reason'])<=500 or not isinstance(r['source'],str) or not r['source'].startswith('https://') or not 8<len(r['source'])<=500 or type(r['originalPrice']) is not int or not 0<r['originalPrice']<=MAX_PRICE:raise ValueError('invalid or duplicate review entry')
  if r['decision']=='replace' and (type(r.get('price')) is not int or not 0<r['price']<=MAX_PRICE):raise ValueError('replacement must be sourced and positive')
  out[key]=r
 return out

def aggregate(docs,reviews):
 meta={}; points=defaultdict(list); issues=[]; groups_for_id=defaultdict(set); identities_for_source=defaultdict(set); sources_for_key=defaultdict(set)
 for doc in docs:
  for source_id,b,m,t,y,price,updated,g in doc['rows']:
   sid=series_id(g,b,m,t,y); key=(b,m,t,y)
   groups_for_id[key].add(g);identities_for_source[source_id].add((g,b,m,t,y));sources_for_key[(g,b,m,t,y)].add(source_id)
   meta.setdefault(sid,{'id':sid,'group':g,'brand':b,'model':m,'trim':t,'year':y,'sourceId':source_id})
   points[sid].append([doc['day'],price,updated])
 used_reviews=set(); result={}
 for sid,m in meta.items():
  key=(m['group'],m['brand'],m['model'],m['trim'],m['year'])
  if len(groups_for_id[key[1:]])!=1 or len(identities_for_source[m['sourceId']])!=1 or len(sources_for_key[key])!=1:
   issues.append({'series':sid,'label':m['brand']+' '+m['model']+' '+m['trim']+' '+str(m['year']),'day':points[sid][-1][0],'reason':'identity-or-group-conflict','price':points[sid][-1][1]});continue
  valid=[];flag_count=0;last=None
  for d,p,u in points[sid]:
   rv=reviews.get((d,sid))
   if rv:
    if rv['originalPrice']!=p:raise ValueError('review does not match immutable original quote')
    used_reviews.add((d,sid))
  # Severe changes are held at series level because an anomalous first quote can contaminate later comparisons.
  severe=[]
  for prev,cur in zip(points[sid],points[sid][1:]):
   if abs(cur[1]-prev[1])/prev[1]>.35 and (cur[0],sid) not in reviews and (prev[0],sid) not in reviews:
    severe.append({'series':sid,'label':' '.join(str(m[k]) for k in ('brand','model','trim','year')),'day':cur[0],'reason':'severe-jump-series-review','price':cur[1],'previous':prev[1],'previousDay':prev[0]})
  if severe:issues.extend(severe);continue
  for d,p,u in points[sid]:
   rv=reviews.get((d,sid)); suspicious=False
   if last:
    gap=(date_s(d)-date_s(last[0])).days
    suspicious=abs(p-last[1])/last[1] >= (.20 if gap<=7 else .35)
   if rv:
    used_reviews.add((d,sid))
    if rv['originalPrice']!=p:raise ValueError('review does not match immutable original quote')
    if rv['decision']=='exclude':flag_count+=1;issues.append({'series':sid,'label':' '.join(str(m[k]) for k in ('brand','model','trim','year')),'day':d,'reason':'documented-exclusion','price':p,'review':rv});continue
    if rv['decision']=='replace':p=rv['price']
    if suspicious or rv['decision']=='replace':issues.append({'series':sid,'label':' '.join(str(m[k]) for k in ('brand','model','trim','year')),'day':d,'reason':'documented-review','price':p,'review':rv})
    suspicious=False
   if suspicious:
    flag_count+=1;issues.append({'series':sid,'label':' '.join(str(m[k]) for k in ('brand','model','trim','year')),'day':d,'reason':'price-jump-review','price':p,'previous':last[1],'previousDay':last[0]});continue
   valid.append([d,p,u,{'source':rv['source'],'checked':rv['checked'],'reason':rv['reason'],'original':rv['originalPrice']} if rv and rv['decision']=='replace' else None]);last=(d,p)
  if len(valid)>=2:result[sid]={**m,'observations':valid,'held':flag_count}
 if set(reviews)!=used_reviews:raise ValueError('review has no matching valid archive identity/day')
 return result,issues

def fixed_basket(series,dates,old=None):
 # Freeze selection based solely on full historical coverage, not price movement. The
 # first publication base cannot silently move when daily data arrives.
 if old:
  if old.get('schema')!=1 or old.get('groups') is None or old.get('base') not in dates:raise ValueError('invalid committed basket')
  return old
 groups={};base=dates[0] if dates else None
 for g in GROUPS:
  picks=[]
  for sid,s in sorted(series.items()):
   if s['group']==g and set(dates).issubset({r[0] for r in s['observations']}):picks.append(sid)
  groups[g]=picks
 return {'schema':1,'base':base,'groups':groups,'selection':'fixed matched series with complete initial dated coverage, equal geometric weights; no substitutions','initialDates':dates}

def index_data(series,dates,basket):
 per={};base=basket.get('base');base_date=date_s(base) if base else None
 for g in GROUPS:
  ids=basket['groups'].get(g,[]);valid_ids=[i for i in ids if i in series and series[i]['group']==g]; cohort=[series[i] for i in valid_ids];model_count=len({(s['brand'],s['model']) for s in cohort});brand_count=len({s['brand'] for s in cohort});n=len(ids)
  obs={s['id']:{r[0]:r[1] for r in s['observations']} for s in cohort}; points=[]
  if base and n and len(valid_ids)==n and all(base in obs[i] for i in ids):
   for d in dates:
    if d<base or not all(d in obs[i] for i in ids):continue
    value=100*math.exp(sum(math.log(obs[i][d]/obs[i][base]) for i in ids)/n);points.append([d,round(value,6)])
  span=(date_s(points[-1][0])-date_s(points[0][0])).days if len(points)>=2 else 0
  gaps=max(((date_s(b[0])-date_s(a[0])).days for a,b in zip(points,points[1:])),default=0)
  ready=n>=GATE['minSeries'] and model_count>=GATE['minModels'] and brand_count>=GATE['minBrands'] and len(points)>=GATE['minDates'] and span>=GATE['minSpanDays'] and gaps<=GATE['maxGapDays'] and bool(points) and points[-1][0]==dates[-1]
  per[g]={'ready':ready,'base':base,'count':n,'models':model_count,'brands':brand_count,'dates':len(points),'spanDays':span,'maxGapDays':gaps,'points':points if ready else [],'coveredLatest':bool(points) and points[-1][0]==dates[-1]}
 # Require valid matched points for all segments. No reweighting when one is unavailable.
 overall={'ready':False,'base':base,'points':[]}
 if all(per[g]['ready'] for g in GROUPS):
  maps=[dict(per[g]['points']) for g in GROUPS];common=sorted(set.intersection(*(set(m) for m in maps))); span=(date_s(common[-1])-date_s(common[0])).days if len(common)>1 else 0;gaps=max(((date_s(b)-date_s(a)).days for a,b in zip(common,common[1:])),default=0)
  if len(common)>=GATE['minDates'] and span>=GATE['minSpanDays'] and common[-1]==dates[-1] and gaps<=GATE['maxGapDays']:
   overall={'ready':True,'base':base,'points':[[d,round(100*math.exp(sum(math.log(m[d]/100) for m in maps)/3),6)] for d in common],'count':sum(per[g]['count'] for g in GROUPS),'dates':len(common),'spanDays':span,'weights':'equal across 3 segments, no market-share assertion'}
 return {'method':'Jevons fixed exact series, base=100; equal weights per series, overall geometric mean of 3 equally weighted categories','base':base,'requirements':GATE,'groups':per,'overall':overall}

def movement(series,dates):
 if len(dates)<2:return {'available':False,'reason':'insufficient dates'}
 a,b=dates[-2:]; vals=[]
 for sid,s in series.items():
  m={d:p for d,p,_,_ in s['observations']}
  if a in m and b in m:
   delta=m[b]-m[a];pct=round(100*delta/m[a],6);vals.append({'id':sid,'group':s['group'],'brand':s['brand'],'model':s['model'],'trim':s['trim'],'year':s['year'],'before':m[a],'after':m[b],'delta':delta,'percent':pct})
 if len(vals)<20:return {'available':False,'start':a,'end':b,'matched':len(vals),'reason':'fewer than 20 matched series'}
 return {'available':True,'start':a,'end':b,'gapDays':(date_s(b)-date_s(a)).days,'matched':len(vals),'upCount':sum(x['delta']>0 for x in vals),'downCount':sum(x['delta']<0 for x in vals),'flatCount':sum(x['delta']==0 for x in vals),'up':sorted((x for x in vals if x['delta']>0),key=lambda x:(-x['percent'],x['id']))[:5],'down':sorted((x for x in vals if x['delta']<0),key=lambda x:(x['percent'],x['id']))[:5]}

def build(root=ROOT,write=True):
 docs=validated_days(root); dates=[d['day'] for d in docs]
 if not dates:raise ValueError('no verified historical days')
 series,issues=aggregate(docs,review_map(root));basket_path=root/ARCHIVE/'basket.json';basket=fixed_basket(series,dates,read(basket_path) if basket_path.exists() else None);idx=index_data(series,dates,basket)
 groups={g:{'series':sum(s['group']==g for s in series.values()),'observations':sum(len(s['observations']) for s in series.values() if s['group']==g)} for g in GROUPS}
 summary={'schema':1,'source':SOURCE,'currency':'TOMAN','priceKind':'estimated new-car market quotes; not completed transactions','firstDay':dates[0],'lastDay':dates[-1],'lastSourceAt':docs[-1]['fetchedAt'],'dateCount':len(dates),'dates':dates,'groups':groups,'seriesCount':len(series),'observationCount':sum(len(s['observations']) for s in series.values()),'sourceObservations':sum(len(d['rows']) for d in docs),'staleExcluded':sum(d['staleExcluded'] for d in docs),'unclassifiedExcluded':sum(d.get('unclassifiedExcluded',0) for d in docs),'issuesCount':len(issues),'pendingIssues':sum(x['reason'] in ('price-jump-review','identity-or-group-conflict','severe-jump-series-review') for x in issues),'index':idx,'moves':movement(series,dates),'dailyEvidence':[{'day':d['day'],'fetchedAt':d['fetchedAt'],'commit':d['snapshotCommit'],'sha256':d['snapshotSha256'],'rawSnapshotSha256':d.get('rawSnapshotSha256'),'rows':len(d['rows']),'staleExcluded':d['staleExcluded'],'unclassifiedExcluded':d.get('unclassifiedExcluded',0),'classificationCommit':d.get('classificationCommit')} for d in docs],'ranges':{str(k):list(v) for k,v in RANGES.items()}}
 catalog=[{**{k:s[k] for k in ('id','group','brand','model','trim','year','held')},'first':s['observations'][0][0],'last':s['observations'][-1][0],'points':len(s['observations'])} for s in sorted(series.values(),key=lambda x:(GROUPS.index(x['group']),x['brand'],x['model'],x['trim'],x['year']))]
 if write:
  if not basket_path.exists():atomic(basket_path,encode(basket))
  atomic(root/OUT/'basket.json',encode(basket))
  template=root/'scripts/price-history-template.html'
  if template.exists():
   fa=lambda v:str(v).translate(str.maketrans('0123456789','۰۱۲۳۴۵۶۷۸۹'))
   page=template.read_text(encoding='utf-8')
   for key,val in {'SERIES':fa(summary['seriesCount']),'DATES':fa(summary['dateCount']),'LAST':summary['lastDay'],'LAST_LABEL':fa(summary['lastDay'])+' (میلادی)','BASE_LABEL':fa(idx['base'] or 'نامشخص')+' (میلادی)'}.items():page=page.replace('{{'+key+'}}',str(val))
   if '{{' in page:raise ValueError('unresolved price history page template')
   atomic(root/OUT/'index.html',page)
  atomic(root/OUT/'summary.json',encode(summary));atomic(root/OUT/'catalog.json',encode({'schema':1,'series':catalog}));atomic(root/OUT/'issues.json',encode({'schema':1,'issues':issues}))
  # Retain all original archive days, but serve only the latest 365 calendar days in lightweight on-demand group bundles.
  cutoff=(date_s(dates[-1])-timedelta(days=365)).isoformat()
  for g in GROUPS:
   atom={s['id']:[[r[0],r[1],r[2],r[3]] for r in s['observations'] if r[0]>=cutoff] for s in series.values() if s['group']==g};atomic(root/OUT/(g+'.json'),encode({'schema':1,'group':g,'series':atom}))
 return summary

def main():
 ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--root',type=Path,default=ROOT);ap.add_argument('--snapshot',type=Path);ap.add_argument('--table',type=Path);ap.add_argument('--date');ap.add_argument('--commit');ap.add_argument('--append-only',action='store_true');ap.add_argument('--dry-run',action='store_true');a=ap.parse_args()
 if a.snapshot or a.table or a.date:
  if not(a.snapshot and a.table and a.date) or a.dry_run:raise ValueError('require snapshot, table, date; do not combine with dry-run')
  append_day(a.root,read(a.snapshot),a.table.read_text(encoding='utf-8'),a.date,a.commit)
 if not a.append_only:print(encode(build(a.root,not a.dry_run)))
if __name__=='__main__':main()
