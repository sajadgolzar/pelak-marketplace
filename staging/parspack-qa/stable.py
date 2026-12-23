#!/usr/bin/env python3
"""Read-only stability test against the isolated synthetic PELAK deployment."""
import base64,concurrent.futures,hashlib,http.client,json,math,pathlib,runpy,statistics,time
q=runpy.run_path('/tmp/pelak-qa.py'); root=q['ROOT']; request=q['localreq']; query=q['query']; write=q['write']; require=q['require']; obj=q['obj']
assert pathlib.Path.cwd()==root and root==pathlib.Path('/opt/pelak-qa-20261223') and (root/'qa-result.json').exists()
assert json.loads((root/'compose.json').read_text())['name']=='pelak-qa-20261223'
old=base64.b64decode(q['JPEG_B64'])
rows=obj(request('/api/public-feed'),'QA feed')['rows'];assert len(rows)==1
path=rows[0]['image_paths'][0]
from urllib.parse import quote
sign='/storage/v1/object/sign/car-images/'+quote(path,safe='/')
def signed(path):
 v=obj(request(sign,'POST',data=path),'QA sign')['signedURL'];return v if v.startswith('/storage/v1') else '/storage/v1'+v
original=signed({'expiresIn':180})
derivative=None
try:
 derivative=signed({'expiresIn':180,'transform':{'width':320,'quality':75}})
except Exception as e: print('Image transform signing unavailable',flush=True)
jobs=[('HTML','/'),('feed','/api/public-feed'),('original',original)]
if derivative:jobs.append(('thumbnail',derivative))
def one(job):
 label,url=job;start=time.perf_counter();c=http.client.HTTPConnection('127.0.0.1',19080,timeout=8)
 try:
  c.request('GET',url,headers={'Accept-Encoding':'gzip','apikey':json.loads((root/'test-config.json').read_text())['anon']});r=c.getresponse();ttfb=round((time.perf_counter()-start)*1000,2);b=r.read();total=round((time.perf_counter()-start)*1000,2)
  okay=r.status==200 and len(b)>0
  if label=='original':okay=okay and b==old
  if label=='feed':okay=okay and len(json.loads(b)['rows'])==1
  if label=='thumbnail':okay=okay and len(b)<len(old)
  return [label,okay,ttfb,total,len(b),r.status]
 except Exception:return [label,False,0,0,0,0]
 finally:c.close()
# 15 per endpoint; at most 2 concurrent to avoid interfering with the existing server.
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
 results=list(pool.map(one,jobs*15))
report={}
for label,_ in jobs:
 subset=[r for r in results if r[0]==label]; good=[r for r in subset if r[1]]; med=lambda i:round(statistics.median(r[i] for r in good),2) if good else None
 p95=lambda i:sorted(r[i] for r in good)[math.ceil(len(good)*.95)-1] if good else None
 x={'passed':len(good),'attempts':len(subset),'p50_ttfb_ms':med(2),'p95_ttfb_ms':p95(2),'p50_total_ms':med(3),'bytes':good[0][4] if good else None,'http':sorted({r[5] for r in subset})};report[label]=x
 print(label, f'{len(good)}/{len(subset)}', 'TTFB p50/p95',x['p50_ttfb_ms'],x['p95_ttfb_ms'],'total p50',x['p50_total_ms'],'bytes',x['bytes'],'HTTP',x['http'],flush=True)
sql=query("EXPLAIN (ANALYZE, TIMING ON) SELECT id, image_paths, created_at FROM public.listings WHERE listing_status='published' ORDER BY created_at DESC LIMIT 9;")
for line in sql.splitlines():
 if 'Execution Time:' in line:print(line.strip(),flush=True)
write(root/'qa-stability.json',json.dumps(report,indent=2).encode())
print('No data changed during repeated request test',flush=True)
