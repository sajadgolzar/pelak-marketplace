import json, tempfile, unittest, sys
from datetime import timedelta
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent)); import build_price_history as h
class History(unittest.TestCase):
 def test_actual_evidence(self):
  docs=[d for d in h.validated_days(h.ROOT) if d['day']<='2026-12-23'];self.assertEqual(len(docs),30);self.assertEqual(docs[0]['day'],'2026-11-21');self.assertEqual(docs[-1]['day'],'2026-12-23');self.assertEqual(sum(len(x['rows']) for x in docs),15579);self.assertTrue(all(x['snapshotCommit'] and x['rawSnapshotSha256'] for x in docs));self.assertNotIn('2026-12-10',[d['day'] for d in docs]);self.assertNotIn('2026-12-21',[d['day'] for d in docs]);self.assertEqual(len({d['day'] for d in docs}),30)
 def test_build_reproducible_actual(self):
  doc=h.build(h.ROOT,False);self.assertEqual(doc,h.read(h.ROOT/h.OUT/'summary.json'));docs=[d for d in h.validated_days(h.ROOT) if d['day']<='2026-12-23'];series,issues=h.aggregate(docs,{});self.assertEqual(len(series),519);self.assertEqual(sum(len(s['observations']) for s in series.values()),15156);dates=[x['day'] for x in docs];idx=h.index_data(series,dates,h.read(h.ROOT/h.ARCHIVE/'basket.json'));self.assertEqual(idx['overall']['count'],469);self.assertTrue(idx['overall']['ready']);self.assertEqual(idx['overall']['points'][0],['2026-11-21',100.0]);self.assertEqual(idx['overall']['dates'],30);self.assertEqual(h.movement(series,dates)['matched'],512)
 def test_archived_day_immutable(self):
  with tempfile.TemporaryDirectory() as d:
   root=Path(d);s=h.read(h.ROOT/'pelak-market-snapshot.json');html=(h.ROOT/'prices/index.html').read_text();day=h.timestamp(s['fetchedAt']).date().isoformat();self.assertTrue(h.append_day(root,s,html,day));self.assertFalse(h.append_day(root,s,html,day));self.assertRaises(ValueError,h.append_day,root,s,html+'x',day);self.assertEqual(len(h.validated_days(root)),1)
 def test_bad_snapshot_and_date(self):
  s=h.read(h.ROOT/'pelak-market-snapshot.json');html=(h.ROOT/'prices/index.html').read_text();self.assertRaises(ValueError,h.make_day,s,html,(h.timestamp(s['fetchedAt']).date()-timedelta(days=1)).isoformat());s['rows'][0]['price']=0;self.assertRaises(ValueError,h.checked_snapshot,s)
 def test_severe_series_quarantined_then_documented_review(self):
  rows=[['x','brand','model','trim',1405,1000,'2026-12-01T10:00:00+03:30','domestic']];docs=[{'day':'2026-12-01','rows':rows},{'day':'2026-12-02','rows':[['x','brand','model','trim',1405,100,'2026-12-02T10:00:00+03:30','domestic']]},{'day':'2026-12-03','rows':[['x','brand','model','trim',1405,1010,'2026-12-03T10:00:00+03:30','domestic']]}];sid=h.series_id('domestic','brand','model','trim',1405);series,issues=h.aggregate(docs,{});self.assertNotIn(sid,series);self.assertEqual(len(issues),2);review={('2026-12-02',sid):{'decision':'replace','originalPrice':100,'price':1005,'source':'https://example.test/verified','reason':'synthetic fixture only','checked':'2026-12-04'}};series,issues=h.aggregate(docs,review);self.assertEqual([x[1] for x in series[sid]['observations']],[1000,1005,1010]);self.assertEqual(docs[1]['rows'][0][5],100)
 def test_sparse_index_fail_closed(self):
  docs=h.validated_days(h.ROOT)[:3];series,_=h.aggregate(docs,{});dates=[x['day'] for x in docs];b=h.fixed_basket(series,dates);idx=h.index_data(series,dates,b);self.assertFalse(idx['overall']['ready']);self.assertEqual(idx['overall']['points'],[]);self.assertFalse(any(g['ready'] for g in idx['groups'].values()))
 def test_fixed_basket_does_not_replace_missing(self):
  doc=h.build(h.ROOT,False);docs=[d for d in h.validated_days(h.ROOT) if d['day']<='2026-12-23'];series,_=h.aggregate(docs,{});basket=h.read(h.ROOT/h.ARCHIVE/'basket.json');i=basket['groups']['domestic'][0];series[i]['observations'].pop();idx=h.index_data(series,[x['day'] for x in docs],basket);self.assertFalse(idx['groups']['domestic']['ready']);self.assertFalse(idx['overall']['ready']);self.assertEqual(idx['groups']['domestic']['count'],82)
 def test_uncategorized_and_stale_not_published(self):
  doc=h.build(h.ROOT,False);self.assertGreaterEqual(doc['staleExcluded'],41);self.assertGreaterEqual(doc['unclassifiedExcluded'],36);self.assertLess(doc['observationCount'],doc['sourceObservations']);self.assertEqual(sum(x['observations'] for x in doc['groups'].values()),doc['observationCount'])
 def test_no_sensitive_prices_or_database_changes_in_history(self):
  s=(h.ROOT/'scripts/sync_daily_price_tables.py').read_text();self.assertIn('held-for-review',s);self.assertIn('price_history.append_day',s);self.assertIn('price_history.build',s);self.assertNotIn('apply_migration',s)
if __name__=='__main__':unittest.main()
