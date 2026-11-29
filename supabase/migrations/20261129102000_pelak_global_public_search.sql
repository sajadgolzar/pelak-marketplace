-- Public search only. Existing RLS and column privileges remain authoritative.
create or replace function public.pelak_search_normalize_v1(value text)
returns text language sql immutable strict security invoker set search_path = ''
as $$
 select pg_catalog.regexp_replace(pg_catalog.translate(pg_catalog.lower(value), 'يك', 'یک'), '[[:space:]‌-]+', '', 'g')
$$;
create or replace function public.pelak_search_public_v1(p_filters jsonb default '{}'::jsonb)
returns setof public.listings
language sql stable security invoker set search_path = ''
as $$
 select l.* from public.listings l
 where l.listing_status = 'published'
 and (coalesce(p_filters->>'make','')='' or public.pelak_search_normalize_v1(l.make)=public.pelak_search_normalize_v1(p_filters->>'make'))
 and (coalesce(p_filters->>'model','')='' or public.pelak_search_normalize_v1(l.model)=public.pelak_search_normalize_v1(p_filters->>'model'))
 and (coalesce(p_filters->>'trim','')='' or public.pelak_search_normalize_v1(l.trim)=public.pelak_search_normalize_v1(p_filters->>'trim'))
 and (coalesce(p_filters->>'country','')='' or l.country=p_filters->>'country')
 and (coalesce(p_filters->>'status','')='' or l.vehicle_status=p_filters->>'status')
 and (coalesce(p_filters->>'currency','')='' or l.currency=p_filters->>'currency')
 and (coalesce(p_filters->>'q','')='' or pg_catalog.strpos(public.pelak_search_normalize_v1(concat_ws(' ',l.title,l.make,l.model,l.trim)),public.pelak_search_normalize_v1(p_filters->>'q'))>0)
 and (coalesce(p_filters->>'custom_model','')='' or pg_catalog.strpos(lower(concat_ws(' ',l.make,l.model,l.trim,l.title)),lower(p_filters->>'custom_model'))>0)
 and (coalesce(p_filters->>'custom_trim','')='' or pg_catalog.strpos(lower(concat_ws(' ',l.trim,l.title)),lower(p_filters->>'custom_trim'))>0)
 and (p_filters->>'min_year' is null or l.year >= (p_filters->>'min_year')::numeric)
 and (p_filters->>'max_year' is null or l.year <= (p_filters->>'max_year')::numeric)
 and (p_filters->>'max_km' is null or l.mileage_km <= (p_filters->>'max_km')::numeric)
 and (p_filters->>'min_cc' is null or l.engine_cc >= (p_filters->>'min_cc')::numeric)
 and (p_filters->>'max_cc' is null or l.engine_cc <= (p_filters->>'max_cc')::numeric)
 and (p_filters->>'min_hp' is null or l.engine_power_hp >= (p_filters->>'min_hp')::numeric)
 and (p_filters->>'max_hp' is null or l.engine_power_hp <= (p_filters->>'max_hp')::numeric)
 and (p_filters->>'min_price' is null or (not coalesce(l.price_negotiable,false) and l.price >= (p_filters->>'min_price')::numeric))
 and (p_filters->>'max_price' is null or (not coalesce(l.price_negotiable,false) and l.price <= (p_filters->>'max_price')::numeric))
 and (coalesce(p_filters->>'negotiable','')='' or coalesce(l.price_negotiable,false)=(p_filters->>'negotiable'='negotiable'))
 and (coalesce(p_filters->>'body_condition','')='' or coalesce(l.body_condition,'unknown')=p_filters->>'body_condition')
 and (coalesce(p_filters->>'technical_condition','')='' or coalesce(l.technical_condition,'unknown')=p_filters->>'technical_condition')
 and (coalesce(p_filters->>'comprehensive_insurance','')='' or coalesce(l.comprehensive_insurance,'unknown')=p_filters->>'comprehensive_insurance')
 and (coalesce(p_filters->>'third_party_insurance','')='' or coalesce(l.third_party_insurance,'unknown')=p_filters->>'third_party_insurance')
$$;
revoke all on function public.pelak_search_public_v1(jsonb) from public;
grant execute on function public.pelak_search_public_v1(jsonb) to anon, authenticated;
revoke all on function public.pelak_search_normalize_v1(text) from public;
grant execute on function public.pelak_search_normalize_v1(text) to anon, authenticated;
notify pgrst, 'reload schema';
