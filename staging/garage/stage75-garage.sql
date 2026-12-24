-- Stage 7.5: isolated QA only. Production requires separately approved migration.
BEGIN;
CREATE SCHEMA pelak_garage_private;
REVOKE ALL ON SCHEMA pelak_garage_private FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA pelak_garage_private TO authenticated;
CREATE TABLE pelak_garage_private.gate(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO pelak_garage_private.gate VALUES(true,false);
ALTER TABLE pelak_garage_private.gate ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION pelak_garage_private.enabled() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT enabled FROM pelak_garage_private.gate WHERE singleton $$;
REVOKE ALL ON FUNCTION pelak_garage_private.enabled() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_garage_private.enabled() TO authenticated;
CREATE FUNCTION public.pelak_garage_ready_v1() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT auth.uid() IS NOT NULL AND pelak_garage_private.enabled() $$;
REVOKE ALL ON FUNCTION public.pelak_garage_ready_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_garage_ready_v1() TO authenticated;
CREATE TABLE public.pelak_garage_vehicles (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 make text NOT NULL CHECK(char_length(btrim(make)) BETWEEN 1 AND 100),model text NOT NULL CHECK(char_length(btrim(model)) BETWEEN 1 AND 100),trim text CHECK(char_length(trim)<=100),
 model_year integer NOT NULL CHECK(model_year BETWEEN 1350 AND 1450 OR model_year BETWEEN 1950 AND 2100),nickname text CHECK(char_length(nickname)<=70),color text CHECK(char_length(color)<=60),mileage_km integer CHECK(mileage_km BETWEEN 0 AND 1000000),
 body_condition text CHECK(body_condition IN('clean','minor_paint','multi_paint','replaced','structural','unknown')),technical_condition text CHECK(technical_condition IN('healthy','minor','major','unknown')),
 paint_count smallint CHECK(paint_count BETWEEN 0 AND 10), replaced_count smallint CHECK(replaced_count BETWEEN 0 AND 10), repair_cost bigint CHECK(repair_cost BETWEEN 0 AND 10000000000000),
 purchase_date date CHECK(purchase_date>='1900-01-01' AND purchase_date<=current_date),purchase_price bigint CHECK(purchase_price BETWEEN 1 AND 10000000000000),photo_path text,
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),UNIQUE(id,owner_id),CHECK(coalesce(paint_count,0)+coalesce(replaced_count,0)<=10),
 CHECK(photo_path IS NULL OR photo_path ~ ('^'||owner_id::text||'/'||id::text||'/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}[.]jpg$'))
);
CREATE INDEX pelak_garage_vehicles_owner_idx ON public.pelak_garage_vehicles(owner_id,updated_at DESC,id);
CREATE TABLE public.pelak_garage_reminders (
 id uuid PRIMARY KEY,owner_id uuid NOT NULL DEFAULT auth.uid(),vehicle_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN('third_party','body_insurance','inspection','oil','filters','timing_belt','brakes','gearbox','tires','custom')),
 label text NOT NULL CHECK(char_length(btrim(label)) BETWEEN 1 AND 120),due_date date CHECK(due_date BETWEEN '1900-01-01' AND '2200-01-01'),due_km integer CHECK(due_km BETWEEN 0 AND 1000000),
 offsets integer[] NOT NULL DEFAULT ARRAY[30,7,1,0] CHECK(cardinality(offsets) BETWEEN 1 AND 12 AND array_position(offsets,NULL) IS NULL AND 0<=ALL(offsets) AND 90>=ALL(offsets)),
 enabled boolean NOT NULL DEFAULT true, schedule_id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT statement_timestamp(),updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 CHECK(due_date IS NOT NULL OR due_km IS NOT NULL), UNIQUE(id,owner_id),FOREIGN KEY(vehicle_id,owner_id) REFERENCES public.pelak_garage_vehicles(id,owner_id) ON DELETE CASCADE
);
CREATE INDEX pelak_garage_reminders_owner_idx ON public.pelak_garage_reminders(owner_id,vehicle_id,enabled);
CREATE TABLE public.pelak_garage_services (
 id uuid PRIMARY KEY,owner_id uuid NOT NULL DEFAULT auth.uid(),vehicle_id uuid NOT NULL,
 kind text NOT NULL CHECK(char_length(btrim(kind)) BETWEEN 1 AND 120),performed_on date NOT NULL CHECK(performed_on BETWEEN '1900-01-01' AND current_date),mileage_km integer CHECK(mileage_km BETWEEN 0 AND 1000000),amount bigint CHECK(amount BETWEEN 0 AND 10000000000000),workshop text CHECK(char_length(workshop)<=120),notes text CHECK(char_length(notes)<=1000),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),FOREIGN KEY(vehicle_id,owner_id) REFERENCES public.pelak_garage_vehicles(id,owner_id) ON DELETE CASCADE
);
CREATE INDEX pelak_garage_services_owner_idx ON public.pelak_garage_services(owner_id,vehicle_id,performed_on DESC);
CREATE TABLE public.pelak_garage_expenses (
 id uuid PRIMARY KEY,owner_id uuid NOT NULL DEFAULT auth.uid(),vehicle_id uuid NOT NULL,
 category text NOT NULL CHECK(category IN('fuel','insurance','repair','service','parts','toll','other')),paid_on date NOT NULL CHECK(paid_on BETWEEN '1900-01-01' AND current_date),amount bigint NOT NULL CHECK(amount BETWEEN 0 AND 10000000000000),notes text CHECK(char_length(notes)<=1000),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),FOREIGN KEY(vehicle_id,owner_id) REFERENCES public.pelak_garage_vehicles(id,owner_id) ON DELETE CASCADE
);
CREATE INDEX pelak_garage_expenses_owner_idx ON public.pelak_garage_expenses(owner_id,vehicle_id,paid_on DESC);
-- Estimates are explicitly device-computed scenarios, not public transaction data; never reconstruct historical prices.
CREATE TABLE public.pelak_garage_estimates (
 id uuid PRIMARY KEY,owner_id uuid NOT NULL DEFAULT auth.uid(),vehicle_id uuid NOT NULL,
 observed_on date NOT NULL CHECK(observed_on BETWEEN '1900-01-01' AND current_date),market_updated_at timestamptz NOT NULL CHECK(market_updated_at<=statement_timestamp()+interval '1 hour'),basis_id text NOT NULL CHECK(char_length(basis_id) BETWEEN 1 AND 100),basis_price bigint NOT NULL CHECK(basis_price BETWEEN 1 AND 10000000000000),
 center bigint NOT NULL CHECK(center BETWEEN 1 AND 10000000000000),low bigint NOT NULL CHECK(low>=0 AND low<=center),high bigint NOT NULL CHECK(high>=center AND high<=11000000000000),scenario_key text NOT NULL CHECK(char_length(scenario_key) BETWEEN 1 AND 300),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),FOREIGN KEY(vehicle_id,owner_id) REFERENCES public.pelak_garage_vehicles(id,owner_id) ON DELETE CASCADE,UNIQUE(vehicle_id,observed_on,scenario_key)
);
CREATE INDEX pelak_garage_estimates_owner_idx ON public.pelak_garage_estimates(owner_id,vehicle_id,observed_on DESC);
CREATE TABLE public.pelak_garage_notices(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),owner_id uuid NOT NULL,reminder_id uuid NOT NULL,vehicle_id uuid NOT NULL,schedule_id uuid NOT NULL,
 notice_key text NOT NULL CHECK(notice_key ~ '^(date:(0|[1-9][0-9]?)|km)$'),created_at timestamptz NOT NULL DEFAULT statement_timestamp(),read_at timestamptz,device_claim uuid,device_claimed_at timestamptz,device_notified_at timestamptz,
 FOREIGN KEY(reminder_id,owner_id) REFERENCES public.pelak_garage_reminders(id,owner_id) ON DELETE CASCADE,FOREIGN KEY(vehicle_id,owner_id) REFERENCES public.pelak_garage_vehicles(id,owner_id) ON DELETE CASCADE, UNIQUE(reminder_id,schedule_id,notice_key)
);
CREATE INDEX pelak_garage_notices_owner_idx ON public.pelak_garage_notices(owner_id,created_at DESC);
CREATE TABLE pelak_garage_private.activity(owner_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,last_seen date NOT NULL);
CREATE TABLE pelak_garage_private.conversions(listing_id uuid PRIMARY KEY REFERENCES public.listings(id) ON DELETE CASCADE,owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,created_at timestamptz NOT NULL DEFAULT statement_timestamp());
CREATE TABLE pelak_garage_private.errors(day date NOT NULL,kind text NOT NULL CHECK(kind IN('load','save','photo','reminder','estimate','conversion')),owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,PRIMARY KEY(day,kind,owner_id));
ALTER TABLE pelak_garage_private.activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_garage_private.conversions ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_garage_private.errors ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA pelak_garage_private FROM PUBLIC,anon,authenticated;
-- Owner ID and foreign keys are enforced by DB. Never grant anonymous or admin role access to another user's rows.
DO $$ DECLARE t text; BEGIN
 FOR t IN SELECT unnest(ARRAY['pelak_garage_vehicles','pelak_garage_reminders','pelak_garage_services','pelak_garage_expenses','pelak_garage_estimates']) LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON public.%I TO authenticated',t);
  EXECUTE format('CREATE POLICY garage_owner_select ON public.%I FOR SELECT TO authenticated USING (owner_id=(SELECT auth.uid()) AND (SELECT pelak_garage_private.enabled()))',t);
  EXECUTE format('CREATE POLICY garage_owner_insert ON public.%I FOR INSERT TO authenticated WITH CHECK (owner_id=(SELECT auth.uid()) AND (SELECT pelak_garage_private.enabled()))',t);
  EXECUTE format('CREATE POLICY garage_owner_update ON public.%I FOR UPDATE TO authenticated USING (owner_id=(SELECT auth.uid()) AND (SELECT pelak_garage_private.enabled())) WITH CHECK (owner_id=(SELECT auth.uid()) AND (SELECT pelak_garage_private.enabled()))',t);
  EXECUTE format('CREATE POLICY garage_owner_delete ON public.%I FOR DELETE TO authenticated USING (owner_id=(SELECT auth.uid()) AND (SELECT pelak_garage_private.enabled()))',t);
 END LOOP;
END $$;
-- Server timestamps and schedule revisions are not writable through the Data API.
REVOKE INSERT,UPDATE ON public.pelak_garage_vehicles,public.pelak_garage_reminders,public.pelak_garage_services,public.pelak_garage_expenses,public.pelak_garage_estimates FROM authenticated;
GRANT INSERT(id,owner_id,make,model,trim,model_year,nickname,color,mileage_km,body_condition,technical_condition,paint_count,replaced_count,repair_cost,purchase_date,purchase_price,photo_path),UPDATE(id,owner_id,make,model,trim,model_year,nickname,color,mileage_km,body_condition,technical_condition,paint_count,replaced_count,repair_cost,purchase_date,purchase_price,photo_path) ON public.pelak_garage_vehicles TO authenticated;
GRANT INSERT(id,owner_id,vehicle_id,kind,label,due_date,due_km,offsets,enabled),UPDATE(id,owner_id,vehicle_id,kind,label,due_date,due_km,offsets,enabled) ON public.pelak_garage_reminders TO authenticated;
GRANT INSERT(id,owner_id,vehicle_id,kind,performed_on,mileage_km,amount,workshop,notes),UPDATE(id,owner_id,vehicle_id,kind,performed_on,mileage_km,amount,workshop,notes) ON public.pelak_garage_services TO authenticated;
GRANT INSERT(id,owner_id,vehicle_id,category,paid_on,amount,notes),UPDATE(id,owner_id,vehicle_id,category,paid_on,amount,notes) ON public.pelak_garage_expenses TO authenticated;
GRANT INSERT(id,owner_id,vehicle_id,observed_on,market_updated_at,basis_id,basis_price,center,low,high,scenario_key) ON public.pelak_garage_estimates TO authenticated;
ALTER TABLE public.pelak_garage_notices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pelak_garage_notices FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.pelak_garage_notices TO authenticated;
CREATE POLICY garage_owner_notices ON public.pelak_garage_notices FOR SELECT TO authenticated USING(owner_id=(SELECT auth.uid()) AND (SELECT pelak_garage_private.enabled()));
CREATE FUNCTION pelak_garage_private.touch_row() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN
 IF NEW.id<>OLD.id OR NEW.owner_id<>OLD.owner_id OR NEW.created_at<>OLD.created_at THEN RAISE invalid_parameter_value; END IF;
 NEW.updated_at=statement_timestamp(); RETURN NEW;
END $$;
CREATE FUNCTION pelak_garage_private.touch_reminder() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN
 IF NEW.id<>OLD.id OR NEW.owner_id<>OLD.owner_id OR NEW.vehicle_id<>OLD.vehicle_id OR NEW.created_at<>OLD.created_at THEN RAISE invalid_parameter_value; END IF;
 NEW.schedule_id=CASE WHEN (NEW.due_date,NEW.due_km,NEW.offsets) IS DISTINCT FROM (OLD.due_date,OLD.due_km,OLD.offsets) OR (NEW.enabled AND NOT OLD.enabled) THEN gen_random_uuid() ELSE OLD.schedule_id END;
 NEW.updated_at=statement_timestamp(); RETURN NEW;
END $$;
CREATE TRIGGER garage_vehicle_touch BEFORE UPDATE ON public.pelak_garage_vehicles FOR EACH ROW EXECUTE FUNCTION pelak_garage_private.touch_row();
CREATE TRIGGER garage_service_touch BEFORE UPDATE ON public.pelak_garage_services FOR EACH ROW EXECUTE FUNCTION pelak_garage_private.touch_row();
CREATE TRIGGER garage_expense_touch BEFORE UPDATE ON public.pelak_garage_expenses FOR EACH ROW EXECUTE FUNCTION pelak_garage_private.touch_row();
CREATE TRIGGER garage_reminder_touch BEFORE UPDATE ON public.pelak_garage_reminders FOR EACH ROW EXECUTE FUNCTION pelak_garage_private.touch_reminder();
-- Compute latest crossed date threshold and kilometre threshold independently from verified owner data.
-- Opening Garage or its existing account inbox triggers this, NOT background push or SMS.
CREATE FUNCTION pelak_garage_private.refresh_notices() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); today date:=(statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date; inserted integer;
BEGIN
 IF actor IS NULL OR NOT pelak_garage_private.enabled() THEN RAISE insufficient_privilege; END IF;
 INSERT INTO pelak_garage_private.activity VALUES(actor,today) ON CONFLICT(owner_id) DO UPDATE SET last_seen=excluded.last_seen WHERE pelak_garage_private.activity.last_seen<>excluded.last_seen;
 INSERT INTO public.pelak_garage_notices(owner_id,reminder_id,vehicle_id,schedule_id,notice_key)
 SELECT actor,r.id,r.vehicle_id,r.schedule_id,stage.key FROM public.pelak_garage_reminders r JOIN public.pelak_garage_vehicles v ON(v.id=r.vehicle_id AND v.owner_id=actor)
 CROSS JOIN LATERAL (SELECT 'date:'||min(off)::text AS key FROM unnest(r.offsets) off WHERE r.due_date IS NOT NULL AND r.due_date-today<=off HAVING count(*)>0 UNION ALL SELECT 'km' WHERE r.due_km IS NOT NULL AND v.mileage_km>=r.due_km) stage
 WHERE r.owner_id=actor AND r.enabled ON CONFLICT(reminder_id,schedule_id,notice_key) DO NOTHING;
 GET DIAGNOSTICS inserted=ROW_COUNT; RETURN inserted;
END $$;
CREATE FUNCTION pelak_garage_private.mark_read(p_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF auth.uid() IS NULL OR NOT pelak_garage_private.enabled() THEN RAISE insufficient_privilege; END IF;
 UPDATE public.pelak_garage_notices SET read_at=coalesce(read_at,statement_timestamp()) WHERE id=p_id AND owner_id=auth.uid(); RETURN FOUND;
END $$;
-- Called only while a user has explicitly enabled the current browser's existing PELAK notification preference.
-- Claim prevents parallel tabs/devices from displaying the same reminder twice. A failed display releases the claim.
CREATE FUNCTION pelak_garage_private.claim_device(p_id uuid,p_token uuid,p_done boolean DEFAULT NULL) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF auth.uid() IS NULL OR NOT pelak_garage_private.enabled() THEN RAISE insufficient_privilege; END IF;
 IF p_token IS NULL THEN RAISE invalid_parameter_value; END IF;
 IF p_done IS NULL THEN
  UPDATE public.pelak_garage_notices n SET device_claim=p_token,device_claimed_at=statement_timestamp() WHERE n.id=p_id AND n.owner_id=auth.uid() AND n.read_at IS NULL AND n.device_notified_at IS NULL AND (n.device_claim IS NULL OR n.device_claimed_at<statement_timestamp()-interval '10 minutes') AND EXISTS(SELECT 1 FROM public.pelak_garage_reminders r WHERE r.id=n.reminder_id AND r.owner_id=n.owner_id AND r.enabled AND r.schedule_id=n.schedule_id);
 ELSE
  UPDATE public.pelak_garage_notices SET device_claim=NULL,device_claimed_at=NULL,device_notified_at=CASE WHEN p_done THEN statement_timestamp() ELSE NULL END WHERE id=p_id AND owner_id=auth.uid() AND device_claim=p_token AND device_notified_at IS NULL;
 END IF;
 RETURN FOUND;
END $$;
CREATE FUNCTION pelak_garage_private.record_conversion(p_vehicle uuid,p_listing uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE actor uuid:=auth.uid(); BEGIN
 IF actor IS NULL OR NOT pelak_garage_private.enabled() THEN RAISE insufficient_privilege; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.pelak_garage_vehicles WHERE id=p_vehicle AND owner_id=actor) OR NOT EXISTS(SELECT 1 FROM public.listings WHERE id=p_listing AND user_id=actor AND created_at BETWEEN statement_timestamp()-interval '30 minutes' AND statement_timestamp()) THEN RETURN false; END IF;
 INSERT INTO pelak_garage_private.conversions(listing_id,owner_id) VALUES(p_listing,actor) ON CONFLICT DO NOTHING; RETURN true;
END $$;
CREATE FUNCTION pelak_garage_private.record_error(p_kind text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE today date:=(statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date; BEGIN
 IF auth.uid() IS NULL OR NOT pelak_garage_private.enabled() THEN RETURN false; END IF;
 IF p_kind NOT IN('load','save','photo','reminder','estimate','conversion') THEN RETURN false; END IF;
 INSERT INTO pelak_garage_private.errors VALUES(today,p_kind,auth.uid()) ON CONFLICT DO NOTHING; RETURN true;
END $$;
CREATE FUNCTION pelak_garage_private.report() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
 RETURN jsonb_build_object('enabled',pelak_garage_private.enabled(),'users',(SELECT count(DISTINCT owner_id) FROM public.pelak_garage_vehicles),'vehicles',(SELECT count(*) FROM public.pelak_garage_vehicles),'active30',(SELECT count(*) FROM pelak_garage_private.activity WHERE last_seen>=((statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date-29)),'reminders',(SELECT count(*) FROM public.pelak_garage_reminders WHERE enabled),'services',(SELECT count(*) FROM public.pelak_garage_services),'converted',(SELECT count(*) FROM pelak_garage_private.conversions),'errors30',(SELECT count(*) FROM pelak_garage_private.errors WHERE day>=((statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date-29)));
END $$;
-- Use invoker permissions and owner policies; same service UUID on a retry cannot add a second expense.
CREATE FUNCTION public.pelak_garage_complete_v1(p_reminder uuid,p_expected uuid,p_service uuid,p_performed date,p_km integer,p_amount bigint,p_workshop text,p_notes text,p_next_date date,p_next_km integer) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r public.pelak_garage_reminders%ROWTYPE; actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR NOT pelak_garage_private.enabled() THEN RAISE insufficient_privilege; END IF;
 SELECT * INTO r FROM public.pelak_garage_reminders WHERE id=p_reminder AND owner_id=actor FOR UPDATE;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 IF r.schedule_id<>p_expected THEN
  RETURN EXISTS(SELECT 1 FROM public.pelak_garage_services WHERE id=p_service AND owner_id=actor AND vehicle_id=r.vehicle_id);
 END IF;
 IF p_next_date IS NOT NULL AND p_next_date<=p_performed OR p_next_km IS NOT NULL AND (p_km IS NULL OR p_next_km<=p_km) THEN RAISE invalid_parameter_value; END IF;
 INSERT INTO public.pelak_garage_services(id,owner_id,vehicle_id,kind,performed_on,mileage_km,amount,workshop,notes) VALUES(p_service,actor,r.vehicle_id,r.label,p_performed,p_km,p_amount,p_workshop,p_notes) ON CONFLICT(id) DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM public.pelak_garage_services WHERE id=p_service AND owner_id=actor AND vehicle_id=r.vehicle_id AND kind=r.label AND performed_on=p_performed) THEN RAISE invalid_parameter_value; END IF;
 UPDATE public.pelak_garage_reminders SET enabled=(p_next_date IS NOT NULL OR p_next_km IS NOT NULL),due_date=CASE WHEN p_next_date IS NULL AND p_next_km IS NULL THEN r.due_date ELSE p_next_date END,due_km=CASE WHEN p_next_date IS NULL AND p_next_km IS NULL THEN r.due_km ELSE p_next_km END WHERE id=p_reminder;
 IF p_km IS NOT NULL THEN UPDATE public.pelak_garage_vehicles SET mileage_km=p_km WHERE id=r.vehicle_id AND coalesce(mileage_km,0)<=p_km; END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.pelak_garage_complete_v1(uuid,uuid,uuid,date,integer,bigint,text,text,date,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_garage_complete_v1(uuid,uuid,uuid,date,integer,bigint,text,text,date,integer) TO authenticated;
CREATE FUNCTION public.pelak_garage_device_v1(p_id uuid,p_token uuid,p_done boolean DEFAULT NULL) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_garage_private.claim_device(p_id,p_token,p_done) $$;
REVOKE ALL ON FUNCTION public.pelak_garage_device_v1(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_garage_device_v1(uuid,uuid,boolean) TO authenticated;
CREATE FUNCTION public.pelak_garage_refresh_v1() RETURNS integer LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_garage_private.refresh_notices() $$;
CREATE FUNCTION public.pelak_garage_mark_read_v1(p_id uuid) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_garage_private.mark_read(p_id) $$;
CREATE FUNCTION public.pelak_garage_conversion_v1(p_vehicle uuid,p_listing uuid) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_garage_private.record_conversion(p_vehicle,p_listing) $$;
CREATE FUNCTION public.pelak_garage_error_v1(p_kind text) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_garage_private.record_error(p_kind) $$;
CREATE FUNCTION public.pelak_garage_report_v1() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_garage_private.report() $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA pelak_garage_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.pelak_garage_refresh_v1(),public.pelak_garage_mark_read_v1(uuid),public.pelak_garage_conversion_v1(uuid,uuid),public.pelak_garage_error_v1(text),public.pelak_garage_report_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_garage_private.enabled(),pelak_garage_private.claim_device(uuid,uuid,boolean),pelak_garage_private.refresh_notices(),pelak_garage_private.mark_read(uuid),pelak_garage_private.record_conversion(uuid,uuid),pelak_garage_private.record_error(text),pelak_garage_private.report(),public.pelak_garage_refresh_v1(),public.pelak_garage_mark_read_v1(uuid),public.pelak_garage_conversion_v1(uuid,uuid),public.pelak_garage_error_v1(text),public.pelak_garage_report_v1() TO authenticated;
-- Prevent a single account from exhausting existing free-storage resources; only new garage rows are bounded.
CREATE FUNCTION pelak_garage_private.limit_vehicle() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$ BEGIN
 IF NEW.owner_id IS DISTINCT FROM auth.uid() THEN RAISE insufficient_privilege; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(NEW.owner_id::text,75001));
 IF EXISTS(SELECT 1 FROM public.pelak_garage_vehicles WHERE id=NEW.id AND owner_id=NEW.owner_id) THEN RETURN NEW; END IF;
 IF (SELECT count(*) FROM public.pelak_garage_vehicles WHERE owner_id=NEW.owner_id)>=30 THEN RAISE EXCEPTION 'garage_vehicle_limit'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION pelak_garage_private.limit_vehicle() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER garage_vehicle_limit BEFORE INSERT ON public.pelak_garage_vehicles FOR EACH ROW EXECUTE FUNCTION pelak_garage_private.limit_vehicle();
CREATE FUNCTION pelak_garage_private.can_upload_photo(p_name text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE actor uuid:=auth.uid(); vehicle uuid; BEGIN
 IF actor IS NULL OR NOT pelak_garage_private.enabled() OR p_name IS NULL OR p_name !~ ('^'||actor::text||'/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}[.]jpg$') THEN RETURN false; END IF;
 vehicle:=split_part(p_name,'/',2)::uuid;
 IF NOT EXISTS(SELECT 1 FROM public.pelak_garage_vehicles WHERE id=vehicle AND owner_id=actor) THEN RETURN false; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(vehicle::text,75002));
 RETURN (SELECT count(*) FROM storage.objects WHERE bucket_id='pelak-garage-private' AND name LIKE actor::text||'/'||vehicle::text||'/%')<4;
END $$;
REVOKE ALL ON FUNCTION pelak_garage_private.can_upload_photo(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_garage_private.can_upload_photo(text) TO authenticated;
-- Private image bucket. Mutate actual object bytes only through Storage API; do not SQL-delete storage.objects.
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types) VALUES('pelak-garage-private','pelak-garage-private',false,5242880,ARRAY['image/jpeg']);
CREATE POLICY garage_photo_select ON storage.objects FOR SELECT TO authenticated USING(bucket_id='pelak-garage-private' AND (SELECT pelak_garage_private.enabled()) AND (storage.foldername(name))[1]=(SELECT auth.uid())::text);
CREATE POLICY garage_photo_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='pelak-garage-private' AND pelak_garage_private.can_upload_photo(name));
CREATE POLICY garage_photo_delete ON storage.objects FOR DELETE TO authenticated USING(bucket_id='pelak-garage-private' AND (SELECT pelak_garage_private.enabled()) AND (storage.foldername(name))[1]=(SELECT auth.uid())::text);
COMMIT;
