#!/usr/bin/env python3
"""Reproducibly import provenance-pinned PELAK snapshots from an audited manifest.
Historical segments are attributed only when provider ID and exact tuple match the
current curated classification. Existing days may never be overwritten.
"""
from pathlib import Path
import argparse, hashlib
import build_price_history as h

def run(root,manifest):
 m=h.read(manifest);current=h.read(root/'pelak-market-snapshot.json');html=(root/'prices/index.html').read_text(encoding='utf-8');mapping=h.classify(current,html)
 if not m.get('complete') or m.get('source')!='https://github.com/sajadgolzar/pelak-marketplace' or not h.re.fullmatch('[a-f0-9]{40}',m['currentTableCommit']):raise ValueError('manifest not verified')
 current_identity={(r['id'],*h.identity(r),mapping[r['id']]) for r in current['rows']};append=0
 if current_identity!={(r['id'],r['brand'],r['model'],r['trim'],r['year'],r['segment']) for r in m['latestTableCategoryMapping']}:raise ValueError('curated mapping mismatch')
 for e in m['latestOnEachFetchDay']:
  path=Path(e['file'])
  if hashlib.sha256(path.read_bytes()).hexdigest()!=e['sha256']:raise ValueError('raw snapshot hash mismatch')
  doc=h.make_historical_day(h.read(path),current,html,e['sourceDay'],e['sha'],m['currentTableCommit']);doc['rawSnapshotSha256']=e['sha256'];p=root/h.ARCHIVE/(doc['day']+'.json')
  if p.exists():
   if h.read(p)!=doc:raise ValueError('historical archive already differs: '+doc['day'])
  else:h.atomic(p,h.encode(doc));append+=1
 return append
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('manifest',type=Path);ap.add_argument('--root',type=Path,default=h.ROOT);a=ap.parse_args();print('Imported',run(a.root,a.manifest),'dated snapshots')
