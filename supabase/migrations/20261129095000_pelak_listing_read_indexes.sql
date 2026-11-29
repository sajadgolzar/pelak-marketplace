-- Two targeted indexes; no row, policy, storage or upload changes.
create index if not exists listings_published_recent_idx
 on public.listings (created_at desc, id desc)
 where listing_status = 'published';
create index if not exists listings_owner_recent_idx
 on public.listings (user_id, created_at desc, id desc);
