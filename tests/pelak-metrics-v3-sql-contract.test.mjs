import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
test('analytics migration bytes match exact reviewed PG17.6 native candidate',()=>{
 for(const [file,sha] of [
  ['supabase/migrations/20261231000000_pelak_metrics_v3.sql','32b6720d8ef619b17583a466dfb92385f3ae84e0317959c3bf427bb328b46737'],
  ['supabase/migrations/20261231000100_pelak_metrics_v3_ingest_cap.sql','1b6ca5e097b40e7f633231a1dc6c178fe55ab250d161c0e13734ea7cd60aeefd'],
  ['supabase/migrations/20261231000200_pelak_metrics_v3_prune_bounded.sql','23a0dffe16abf0ff106382a00a5cb1af2f98b8a223dcda1381ba4ca894c2d696'],
  ['staging/metrics-v3/post-migration-acl.sql','9b08df8f7d413d54d6890a32078519dea6fc9e810e039210e3e807322c6e73e4']
 ])assert.equal(createHash('sha256').update(read(file)).digest('hex'),sha,file);
});
