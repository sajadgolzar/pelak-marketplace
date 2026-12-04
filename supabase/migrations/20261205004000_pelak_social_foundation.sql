-- PELAK social foundation, intentionally not exposed until reviewed RPCs and UI are ready.
-- Existing listing messages, support, listings, and push infrastructure are not modified.
create schema pelak_social;
revoke all on schema pelak_social from public, anon, authenticated;
grant usage on schema pelak_social to service_role;
create table pelak_social.profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 public_id uuid not null unique default gen_random_uuid(),
 display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
 avatar_path text check (avatar_path is null or char_length(avatar_path)<=300),
 show_phone boolean not null default false,
 updated_at timestamptz not null default now()
);
create table pelak_social.comments (
 id uuid primary key default gen_random_uuid(),
 listing_id uuid not null references public.listings(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete cascade,
 parent_id uuid,
 body text not null check (char_length(btrim(body)) between 1 and 500),
 status text not null default 'pending' check(status in ('pending','visible','hidden','deleted')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(listing_id,id),
 foreign key(listing_id,parent_id) references pelak_social.comments(listing_id,id) on delete cascade,
 check(parent_id is distinct from id)
);
create index social_comments_listing_page on pelak_social.comments(listing_id,created_at desc,id desc) where status='visible' and parent_id is null;
create index social_comments_replies on pelak_social.comments(listing_id,parent_id,created_at,id);
create index social_comments_author_recent on pelak_social.comments(author_id,created_at desc);
create index social_comments_review on pelak_social.comments(created_at,id) where status='pending';
create table pelak_social.comment_likes (
 comment_id uuid not null references pelak_social.comments(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(comment_id,user_id)
);
create index social_comment_likes_user on pelak_social.comment_likes(user_id);
create table pelak_social.listing_votes (
 listing_id uuid not null references public.listings(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 vote smallint not null check(vote in (-1,1)),
 updated_at timestamptz not null default now(),
 primary key(listing_id,user_id)
);
create index social_listing_votes_user on pelak_social.listing_votes(user_id);
create table pelak_social.reports (
 id uuid primary key default gen_random_uuid(),
 comment_id uuid not null references pelak_social.comments(id) on delete cascade,
 reporter_id uuid not null references auth.users(id) on delete cascade,
 reason text not null check(reason in ('spam','abuse','fraud','threat','privacy','off_topic','other')),
 detail text check(detail is null or char_length(detail)<=500),
 status text not null default 'pending' check(status in ('pending','resolved','dismissed')),
 created_at timestamptz not null default now(),
 unique(comment_id,reporter_id)
);
create index social_reports_queue on pelak_social.reports(created_at,id) where status='pending';
create index social_reports_reporter on pelak_social.reports(reporter_id);
create table pelak_social.moderation_log (
 id bigint generated always as identity primary key,
 comment_id uuid not null references pelak_social.comments(id) on delete cascade,
 moderator_id uuid references auth.users(id) on delete set null,
 action text not null check(action in ('approve','hide','restore','delete')),
 reason text check(reason is null or char_length(reason)<=500),
 created_at timestamptz not null default now()
);
create index social_mod_comment on pelak_social.moderation_log(comment_id,created_at desc);
create index social_mod_user on pelak_social.moderation_log(moderator_id);
create table pelak_social.notification_queue (
 id bigint generated always as identity primary key,
 recipient_id uuid not null references auth.users(id) on delete cascade,
 actor_id uuid not null references auth.users(id) on delete cascade,
 comment_id uuid not null references pelak_social.comments(id) on delete cascade,
 kind text not null check(kind in ('comment','reply','like')),
 created_at timestamptz not null default now(),
 delivered_at timestamptz,
 check(recipient_id<>actor_id),
 unique(recipient_id,actor_id,comment_id,kind)
);
create index social_notification_pending on pelak_social.notification_queue(created_at,id) where delivered_at is null;
create index social_notification_recipient on pelak_social.notification_queue(recipient_id,created_at desc);
create index social_notification_actor on pelak_social.notification_queue(actor_id);
create index social_notification_comment on pelak_social.notification_queue(comment_id);
-- All data is server-only at this stage; no public policies, no client grants.
alter table pelak_social.profiles enable row level security;
alter table pelak_social.comments enable row level security;
alter table pelak_social.comment_likes enable row level security;
alter table pelak_social.listing_votes enable row level security;
alter table pelak_social.reports enable row level security;
alter table pelak_social.moderation_log enable row level security;
alter table pelak_social.notification_queue enable row level security;
revoke all on all tables in schema pelak_social from public, anon, authenticated;
revoke all on all sequences in schema pelak_social from public, anon, authenticated;
grant select,insert,update,delete on all tables in schema pelak_social to service_role;
grant usage,select on all sequences in schema pelak_social to service_role;
