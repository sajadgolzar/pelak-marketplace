-- Paginated showroom inventory. Each card refers to the original public listing.
-- Visibility follows the existing free/paid showroom rules; no private fields returned.
create or replace function pelak_social.showroom_page(p_slug text,p_before timestamptz default null,p_before_id uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('total',(select count(*) from public.listings l where l.user_id=p.user_id and l.listing_status='published' and (l.expires_at is null or l.expires_at>now())), 'items',coalesce((
 select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id desc) from (
 select l.id,l.title,l.make,l.model,l.year,l.mileage_km,l.price,l.currency,l.price_negotiable,l.city,l.created_at,l.published_at,l.image_paths[1] as cover_path
 from public.listings l where l.user_id=p.user_id and l.listing_status='published' and (l.expires_at is null or l.expires_at>now())
 and (p_before is null and p_before_id is null or p_before is not null and p_before_id is not null and (l.created_at,l.id)<(p_before,p_before_id))
 order by l.created_at desc,l.id desc limit 20
 ) x),'[]'::jsonb))
 from public.pelak_dealer_profiles p
 where p.slug=p_slug and p.status in ('pending','approved')
 and (p.free_profile_public or (p.status='approved' and exists(
 select 1 from public.pelak_dealer_subscriptions s join public.admin_roles a on a.user_id=s.payment_verified_by and a.role='super_admin'
 where s.dealer_id=p.user_id and s.status='active' and s.plan in ('pro','vip') and s.paid_amount>0 and s.starts_at<=now() and s.ends_at>now())))
 limit 1
$$;
revoke all on function pelak_social.showroom_page(text,timestamptz,uuid) from public,anon,authenticated;
grant execute on function pelak_social.showroom_page(text,timestamptz,uuid) to anon,authenticated,service_role;
create or replace function public.pelak_showroom_listings_v1(p_slug text,p_before timestamptz default null,p_before_id uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
 select pelak_social.showroom_page(p_slug,p_before,p_before_id)
$$;
revoke all on function public.pelak_showroom_listings_v1(text,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.pelak_showroom_listings_v1(text,timestamptz,uuid) to anon,authenticated,service_role;
