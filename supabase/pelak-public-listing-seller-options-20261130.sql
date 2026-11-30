create or replace function public.pelak_public_listing_seller_options(p_listing uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('showroom_slug', (
   select p.slug from public.pelak_dealer_profiles p
   where p.user_id=l.user_id and p.status in ('pending','approved') and nullif(btrim(p.slug),'') is not null
     and (p.free_profile_public=true or (p.status='approved' and exists(
       select 1 from public.pelak_dealer_subscriptions s join public.admin_roles a on a.user_id=s.payment_verified_by and a.role='super_admin'
       where s.dealer_id=p.user_id and s.status='active' and s.plan in ('pro','vip') and s.paid_amount>0 and s.starts_at<=now() and s.ends_at>now()
     ))) limit 1
 ),'other_ads',exists(select 1 from public.listings x where x.user_id=l.user_id and x.id<>l.id and x.listing_status='published' and (x.expires_at is null or x.expires_at>now())))
 from public.listings l where l.id=p_listing and l.listing_status='published' and (l.expires_at is null or l.expires_at>now());
$$;
revoke all on function public.pelak_public_listing_seller_options(uuid) from public,anon,authenticated;
grant execute on function public.pelak_public_listing_seller_options(uuid) to anon,authenticated,service_role;
notify pgrst,'reload schema';