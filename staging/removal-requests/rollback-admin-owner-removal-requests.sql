-- Rollback of the candidate only; preserves all audit rows and metadata columns.
-- Authorization required before production changes. Roll back website first.
BEGIN;
DROP TRIGGER IF EXISTS pelak_category_owner_removal_audit_v1 ON public.pelak_category_listing_drafts;
DROP FUNCTION IF EXISTS pelak_listing_audit.capture_category_owner_removal_v1();
DROP FUNCTION IF EXISTS public.pelak_admin_removal_requests_v1(bigint,integer);
CREATE OR REPLACE FUNCTION pelak_listing_audit.capture() returns trigger
language plpgsql security definer set search_path = pg_catalog
as $$
declare fields text[] := '{}'; prior jsonb; current_row jsonb;
begin
 if tg_relid <> 'public.listings'::regclass then raise exception 'Unexpected audit source'; end if;
 if tg_op = 'UPDATE' then
  prior := to_jsonb(old); current_row := to_jsonb(new);
  select coalesce(array_agg(k order by k), '{}'::text[]) into fields
  from jsonb_object_keys(current_row) as keys(k)
  where k <> 'updated_at' and prior->k is distinct from current_row->k;
  if cardinality(fields)=0 then return new; end if;
 end if;
 if tg_op = 'DELETE' then
  insert into pelak_listing_audit.events(listing_id,owner_id,actor_id,event_type,previous_status)
  values(old.id,old.user_id,auth.uid(),tg_op,old.listing_status);
  return old;
 end if;
 insert into pelak_listing_audit.events(listing_id,owner_id,actor_id,event_type,previous_status,new_status,changed_fields)
 values(new.id,new.user_id,auth.uid(),tg_op,case when tg_op='UPDATE' then old.listing_status end,new.listing_status,fields);
 return new;
end;
$$;
COMMIT;
