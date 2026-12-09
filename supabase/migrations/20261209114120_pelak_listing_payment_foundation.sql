-- Private sandbox checkout for optional PELAK listing upgrades. No client writes,
-- no checkout by default, no entitlement changes, and no effect on free drafts.
create schema pelak_payment;
revoke all on schema pelak_payment from public, anon, authenticated, service_role;
create table pelak_payment.sandbox_settings (
    singleton boolean primary key default true check (singleton),
    checkout_enabled boolean not null default false
);
insert into pelak_payment.sandbox_settings default values;
create table pelak_payment.sandbox_plans (
    code text primary key check (code in ('vip', 'pro')),
    amount_irr integer check (amount_irr >= 10000),
    enabled boolean not null default false,
    check (not enabled or amount_irr is not null)
);
insert into pelak_payment.sandbox_plans(code) values ('vip'), ('pro');
create table pelak_payment.sandbox_orders (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    listing_id uuid not null,
    request_key uuid not null,
    plan_code text not null references pelak_payment.sandbox_plans(code),
    amount_irr integer not null check (amount_irr >= 10000),
    state text not null default 'creating' check (state in ('creating', 'checkout_ready', 'start_failed', 'verified')),
    authority text unique check (authority ~ '^S[A-Za-z0-9]{35}$'),
    receipt_ref text unique check (receipt_ref ~ '^[0-9]{1,24}$'),
    created_at timestamptz not null default now(),
    verified_at timestamptz,
    unique (owner_id, request_key),
    check ((state in ('checkout_ready', 'verified')) = (authority is not null)),
    check ((state = 'verified') = (receipt_ref is not null and verified_at is not null))
);
create unique index sandbox_orders_one_checkout_per_listing
    on pelak_payment.sandbox_orders (listing_id)
    where state in ('creating', 'checkout_ready', 'verified');
alter table pelak_payment.sandbox_settings enable row level security;
alter table pelak_payment.sandbox_plans enable row level security;
alter table pelak_payment.sandbox_orders enable row level security;
revoke all on all tables in schema pelak_payment from public, anon, authenticated, service_role;

create function public.pelak_sandbox_checkout_start(p_owner uuid, p_listing uuid, p_plan text, p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare item pelak_payment.sandbox_orders%rowtype;
        price integer;
        created boolean := false;
begin
    if not exists (select 1 from pelak_payment.sandbox_settings where singleton and checkout_enabled) then
        raise exception 'sandbox_disabled';
    end if;
    perform 1 from public.listings where id = p_listing and user_id = p_owner
       and listing_status in ('draft','published') for update;
    if not found then raise exception 'listing_unavailable'; end if;

    -- Serialize checkouts for this listing by locking its row before testing for a prior order.
    select * into item from pelak_payment.sandbox_orders where owner_id = p_owner and request_key = p_request;
    if found then
        if item.listing_id is distinct from p_listing or item.plan_code is distinct from p_plan then
            raise exception 'request_key_conflict';
        end if;
    else
        select * into item from pelak_payment.sandbox_orders where listing_id = p_listing
          and state in ('creating','checkout_ready','verified');
        -- A network error before binding cannot have exposed a payable URL. Only a
        -- stale unbound attempt can be released without a provider reconciliation.
        if found and item.state = 'creating' and item.created_at < now() - interval '5 minutes' then
            update pelak_payment.sandbox_orders set state = 'start_failed' where id = item.id and state = 'creating';
            if found then item := null;
            else select * into item from pelak_payment.sandbox_orders where id = item.id;
            end if;
        end if;
        if item.id is not null then
            if item.owner_id is distinct from p_owner or item.plan_code is distinct from p_plan then
                raise exception 'active_order_conflict';
            end if;
        else
            select amount_irr into price from pelak_payment.sandbox_plans where code = p_plan and enabled;
            if not found then raise exception 'plan_unavailable'; end if;
            insert into pelak_payment.sandbox_orders(owner_id, listing_id, request_key, plan_code, amount_irr)
            values(p_owner, p_listing, p_request, p_plan, price) returning * into item;
            created := true;
        end if;
    end if;
    return jsonb_build_object('id', item.id, 'amount_irr', item.amount_irr, 'authority', item.authority,
        'state', item.state, 'created', created);
end $$;

create function public.pelak_sandbox_checkout_bind(p_id uuid, p_authority text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
    update pelak_payment.sandbox_orders set state = 'checkout_ready', authority = p_authority
    where id = p_id and state = 'creating' and authority is null;
    return found;
end $$;

create function public.pelak_sandbox_checkout_fail_start(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
    update pelak_payment.sandbox_orders set state = 'start_failed'
    where id = p_id and state = 'creating' and authority is null;
    return found;
end $$;

create function public.pelak_sandbox_checkout_lookup(p_authority text)
returns jsonb language sql stable security definer set search_path = '' as $$
    select jsonb_build_object('id', id, 'amount_irr', amount_irr, 'state', state)
    from pelak_payment.sandbox_orders where authority = p_authority
$$;

create function public.pelak_sandbox_checkout_record_verification(p_id uuid, p_authority text, p_amount integer, p_reference text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare item pelak_payment.sandbox_orders%rowtype;
begin
    select * into item from pelak_payment.sandbox_orders where id = p_id and authority = p_authority for update;
    if not found or item.amount_irr is distinct from p_amount then return false; end if;
    if item.state = 'verified' then return item.receipt_ref = p_reference; end if;
    if item.state <> 'checkout_ready' or p_reference is null or p_reference !~ '^[0-9]{1,24}$' then return false; end if;
    update pelak_payment.sandbox_orders set state = 'verified', receipt_ref = p_reference, verified_at = now()
        where id = p_id;
    return true;
end $$;

revoke all on function public.pelak_sandbox_checkout_start(uuid,uuid,text,uuid),
 public.pelak_sandbox_checkout_bind(uuid,text), public.pelak_sandbox_checkout_fail_start(uuid),
 public.pelak_sandbox_checkout_lookup(text), public.pelak_sandbox_checkout_record_verification(uuid,text,integer,text)
 from public, anon, authenticated;
grant execute on function public.pelak_sandbox_checkout_start(uuid,uuid,text,uuid),
 public.pelak_sandbox_checkout_bind(uuid,text), public.pelak_sandbox_checkout_fail_start(uuid),
 public.pelak_sandbox_checkout_lookup(text), public.pelak_sandbox_checkout_record_verification(uuid,text,integer,text)
 to service_role;
