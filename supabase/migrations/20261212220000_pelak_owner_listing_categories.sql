-- Owner-scoped cursor page for the single My Listings screen. No staff/global access.
create index if not exists pelak_listings_owner_created_id_page on public.listings(user_id,created_at desc,id desc);

create function public.pelak_my_listing_management_page(
 p_category text default 'all',
 p_before_at timestamptz default null,
 p_before_id uuid default null,
 p_page_size integer default 12
)
returns table(listing jsonb, category text, published_revision_pending boolean, rejection_reason text)
language plpgsql stable security definer set search_path = ''
as $$
declare owner uuid:=auth.uid();
begin
 if owner is null then raise insufficient_privilege; end if;
 if p_category is null or p_category not in ('all','draft','pending','needs_revision','published','archived')
    or (p_before_at is null)<>(p_before_id is null) then
  raise exception 'Invalid listing page input' using errcode='22023';
 end if;
 return query
 select to_jsonb(l),c.bucket,
   (l.listing_status='published' and exists(
    select 1 from pelak_operations.published_listing_revisions v
    where v.owner_id=owner and v.listing_id=l.id and v.status='pending'
   )),
   case when c.bucket='needs_revision' then rejection.reason else null end
 from public.listings l
 left join public.pelak_listing_submissions submission on submission.listing_id=l.id and submission.user_id=owner
 left join public.pelak_listing_rejections rejection on rejection.listing_id=l.id and rejection.owner_id=owner
 cross join lateral (select case
   when l.listing_status='published' then 'published'
   when l.listing_status in('archived','sold') then 'archived'
   when l.listing_status='draft' and rejection.review_state='needs_revision' then 'needs_revision'
   when l.listing_status='draft' and (submission.listing_id is not null or rejection.review_state='resubmitted') then 'pending'
   when l.listing_status='draft' then 'draft'
   else 'draft'
  end as bucket) c
 where l.user_id=owner and (p_category='all' or c.bucket=p_category)
   and (p_before_at is null or (l.created_at,l.id)<(p_before_at,p_before_id))
 order by l.created_at desc,l.id desc
 limit greatest(1,least(coalesce(p_page_size,12),30))+1;
end;
$$;
revoke all on function public.pelak_my_listing_management_page(text,timestamptz,uuid,integer) from public,anon,authenticated;
grant execute on function public.pelak_my_listing_management_page(text,timestamptz,uuid,integer) to authenticated;
