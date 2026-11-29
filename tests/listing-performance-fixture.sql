-- Test database only. No connection to production.
create table public.listings(
 id uuid primary key, user_id uuid not null, listing_status text not null,
 created_at timestamptz not null, make text, model text, country text, title text
);
create index listings_public_search_idx on public.listings(listing_status,country,make,model);
insert into public.listings
select gen_random_uuid(), md5((n % 1000)::text)::uuid,
 case when n % 5=0 then 'draft' else 'published' end,
 timestamptz '2026-01-01 00:00:00+00' + n*interval '1 second',
 'Brand '||(n%50), 'Model '||(n%200), 'IR', 'Vehicle '||n
from generate_series(1,100000) n;
analyze public.listings;
