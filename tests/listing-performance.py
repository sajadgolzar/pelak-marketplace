import json, subprocess, statistics
def query(sql):
    return subprocess.check_output(['psql','-X','-qAt','-v','ON_ERROR_STOP=1','-c',sql],text=True)
queries = {
 'public_recent': "select id,title from public.listings where listing_status='published' order by created_at desc,id desc limit 10",
 'owner_recent': "select id,title from public.listings where user_id=md5('7')::uuid order by created_at desc,id desc limit 100",
}
def measure():
    result={}
    for name,sql in queries.items():
        rows=query(sql)
        plans=[json.loads(query('explain (analyze,buffers,format json) '+sql))[0] for _ in range(5)]
        result[name]={'rows':rows,'median_ms':statistics.median(p['Execution Time'] for p in plans),
                      'plan':plans[-1]['Plan']}
    return result
before=measure()
subprocess.check_call(['psql','-X','-v','ON_ERROR_STOP=1','-f','supabase/migrations/20261129095000_pelak_listing_read_indexes.sql'])
query('analyze public.listings')
after=measure()
def indices(plan):
    return ([plan['Index Name']] if 'Index Name' in plan else []) + [i for child in plan.get('Plans',[]) for i in indices(child)]
for name in queries:
    assert before[name]['rows']==after[name]['rows'], 'Result changed'
    expected={'public_recent':'listings_published_recent_idx','owner_recent':'listings_owner_recent_idx'}[name]
    used=indices(after[name]['plan'])
    assert expected in used, f'Expected index {expected}; found {used}'
    print(f"BENCHMARK {name}: before={before[name]['median_ms']:.3f} ms after={after[name]['median_ms']:.3f} ms index={expected}",flush=True)
print('PASS: 100000 synthetic rows, same results, both intended indexes used')
