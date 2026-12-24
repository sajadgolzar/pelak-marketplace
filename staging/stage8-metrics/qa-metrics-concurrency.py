#!/usr/bin/env python3
"""UNRUN optional CI harness: only a blank synthetic local PostgreSQL DB.
Requires PostgreSQL client 'psql'; no real secrets or external network allowed.
CI service database: pelak_metrics_test on 127.0.0.1:5432, postgres/pelak-fixture
"""
import concurrent.futures, os, pathlib, subprocess
P=pathlib.Path(__file__).parent
ENV={k:v for k,v in os.environ.items() if not k.startswith('PG')}
ENV.update(PGHOST='127.0.0.1',PGPORT=os.environ.get('PELAK_METRICS_TEST_PORT','5432'),PGDATABASE='pelak_metrics_test',PGUSER='postgres',PGPASSWORD='pelak-fixture',PGCONNECT_TIMEOUT='5')
def run(sql):
    c=subprocess.run(['psql','-X','-qAt','-v','ON_ERROR_STOP=1'],input=sql,text=True,capture_output=True,env=ENV,timeout=60,check=True)
    return c.stdout.strip().splitlines()[-1] if c.stdout.strip() else ''
def assert_eq(actual, expected, what):
    assert actual==expected,(what,actual,expected)
    print('PASS',what,actual)
assert_eq(run("select current_database()||':'||coalesce(to_regclass('public.listings')::text,'blank')"),'pelak_metrics_test:blank','blank local fixture')
run((P/'metrics-fixture.sql').read_text())
run((P/'metrics-cap.sql').read_text())
def uid(i): return '00000000-0000-4000-8000-'+str(i).zfill(12)
listing=uid(500)
run(f"insert into public.listings values('{listing}','{uid(1)}','published')")
d="(now() at time zone 'Asia/Tehran')::date"
def run_concurrent(sqls):
    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as pool:
        return list(pool.map(run,sqls))
def rpc(family,i):
    v=uid(i)
    cmds={
      'analytics':f"select public.pelak_analytics_record('{v}')",
      'guest_views':f"select public.pelak_record_listing_view('{listing}','{v}','web_ir')",
      'growth':f"select public.pelak_growth_record('share_open','{v}')",
      'downloads':f"select public.pelak_record_android_download_click('{v}')"
    }
    return "set role anon;"+cmds[family]
for family,cap,table,daycol in [('analytics',20000,'public.pelak_analytics_visits','visit_day'),('guest_views',20000,'pelak_listing_metrics.guest_views','day'),('growth',5000,'public.pelak_growth_events','day'),('downloads',5000,'public.pelak_android_download_clicks','click_day')]:
    res=run_concurrent([rpc(family,2)]*24)
    assert_eq(run(f"select count(*) from {table} where {daycol}={d}"),'1',family+' duplicate storm inserts one row')
    assert_eq(run(f"select admitted from pelak_listing_metrics.visitor_budget_v1 where family='{family}' and day={d}"),'1',family+' duplicate storm consumes one admission')
    run(f"update pelak_listing_metrics.visitor_budget_v1 set admitted={cap-5} where family='{family}' and day={d}")
    # Separate local client processes exercise real lock contention and split transaction visibility.
    res=run_concurrent([rpc(family,i) for i in range(10,42)])
    assert_eq(run(f"select count(*) from {table} where {daycol}={d}"),'6',family+' 32 unique requests accept only final five')
    assert_eq(run(f"select admitted from pelak_listing_metrics.visitor_budget_v1 where family='{family}' and day={d}"),str(cap),family+' cap atomic')
    if family in ('analytics','guest_views'):
        assert_eq(res.count('t'),5,family+' returning bool preserves final admissions')
    res=run_concurrent([rpc(family,2)]*12)
    if family=='analytics': assert_eq(res.count('t'),12,'analytics duplicate true at cap in real Postgres')
    if family=='guest_views': assert_eq(res.count('f'),12,'guest duplicate false at cap in real Postgres')
    assert_eq(run(f"select count(*) from {table} where {daycol}={d}"),'6',family+' no growth on full cap')
print('MULTICLIENT TEST PASSED')
