set role anon;
do $$
declare n int; leaked int; title_found text;
begin
 select count(*) into n from public.pelak_search_public_v1('{}');
 if n<>161 then raise exception 'Expected 161 public rows, got %',n; end if;
 select count(*) into leaked from public.pelak_search_public_v1('{}') where listing_status<>'published';
 if leaked<>0 then raise exception 'Private row leak'; end if;
 select count(*) into n from (select id from public.pelak_search_public_v1('{}') order by created_at desc,id desc limit 100) q;
 if n<>100 then raise exception 'Wrong first page'; end if;
 if exists(select 1 from (select title from public.pelak_search_public_v1('{}') order by created_at desc,id desc limit 100) q where title='خودرو هدف') then raise exception 'Fixture target should be outside first 100'; end if;
 select count(*),min(title) into n,title_found from public.pelak_search_public_v1('{"make":"بي ام‌و","model":"مدل هدف","min_cc":2400,"max_hp":220,"body_condition":"minor_paint","third_party_insurance":"expired"}');
 if n<>1 or title_found<>'خودرو هدف' then raise exception 'Global filter missed target or leaked draft'; end if;
 select count(*) into n from public.pelak_search_public_v1('{"body_condition":"unknown"}');
 if n<>1 then raise exception 'Null condition not matched'; end if;
 select count(*) into n from public.pelak_search_public_v1('{"min_cc":1600}');
 if n<>160 then raise exception 'Null engine should not match numeric filter'; end if;
 select count(*) into n from (select id from public.pelak_search_public_v1('{}') order by created_at desc,id desc offset 153 limit 9) q;
 if n<>8 then raise exception 'Last page incorrect'; end if;
end $$;
reset role;
set role authenticated;
do $$ begin
 if exists(select 1 from public.pelak_search_public_v1('{}') where listing_status<>'published') then raise exception 'Private row returned to authenticated'; end if;
end $$;
reset role;
select 'PASS: 161 synthetic public listings, target beyond first 100, combined filters, null semantics, pagination and private exclusion' as result;
