-- Isolated CI database only; no production connection.
create role anon nologin;
create role authenticated nologin;
create table public.listings(
 id uuid primary key, title text, make text, model text, trim text, year integer,
 mileage_km integer, price numeric, currency text, price_negotiable boolean,
 country text, vehicle_status text, listing_status text, created_at timestamptz,
 engine_cc integer, engine_power_hp numeric, body_condition text, technical_condition text,
 comprehensive_insurance text, third_party_insurance text
);
alter table public.listings enable row level security;
grant select on public.listings to anon, authenticated;
create policy public_only on public.listings for select to anon,authenticated using (listing_status='published');
insert into public.listings
select gen_random_uuid(), 'خودرو نمونه '||n,'بی ام و','مدل '||n,'تیپ',2020,10000,1000000,'IRR',false,'ایران','ready','published',
 timestamptz '2026-01-01 00:00:00+00' + n*interval '1 minute',
 2000,180,'clean','healthy','valid','valid'
from generate_series(1,160) n;
update public.listings set title='خودرو هدف',model='مدل هدف',engine_cc=2500,engine_power_hp=210,body_condition='minor_paint',third_party_insurance='expired' where title='خودرو نمونه 1';
insert into public.listings select gen_random_uuid(),'خصوصی هدف','بی ام و','مدل هدف','تیپ',2020,10000,1000000,'IRR',false,'ایران','ready','draft',now(),2500,210,'minor_paint','healthy','valid','expired';
insert into public.listings select gen_random_uuid(),'نامشخص','بی ام و','مدل نامشخص','تیپ',2020,10000,1000000,'IRR',false,'ایران','ready','published',now(),null,null,null,null,null,null;
