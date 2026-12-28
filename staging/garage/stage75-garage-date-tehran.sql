-- PELAK: four date constraints only; prior metadata verified, four tables empty.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='15s';
LOCK TABLE public.pelak_garage_vehicles, public.pelak_garage_services, public.pelak_garage_expenses, public.pelak_garage_estimates IN ACCESS EXCLUSIVE MODE;
DO $guard$
BEGIN
 IF (SELECT count(*) FROM public.pelak_garage_vehicles)<>0 THEN RAISE EXCEPTION 'PELAK_GARAGE_BACKUP_MISMATCH'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.pelak_garage_vehicles'::regclass AND conname='pelak_garage_vehicles_purchase_date_check' AND pg_get_constraintdef(oid)=$def$CHECK (((purchase_date >= '1900-01-01'::date) AND (purchase_date <= CURRENT_DATE)))$def$) THEN RAISE EXCEPTION 'PELAK_GARAGE_SCHEMA_MISMATCH'; END IF;
 IF (SELECT count(*) FROM public.pelak_garage_services)<>0 THEN RAISE EXCEPTION 'PELAK_GARAGE_BACKUP_MISMATCH'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.pelak_garage_services'::regclass AND conname='pelak_garage_services_performed_on_check' AND pg_get_constraintdef(oid)=$def$CHECK (((performed_on >= '1900-01-01'::date) AND (performed_on <= CURRENT_DATE)))$def$) THEN RAISE EXCEPTION 'PELAK_GARAGE_SCHEMA_MISMATCH'; END IF;
 IF (SELECT count(*) FROM public.pelak_garage_expenses)<>0 THEN RAISE EXCEPTION 'PELAK_GARAGE_BACKUP_MISMATCH'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.pelak_garage_expenses'::regclass AND conname='pelak_garage_expenses_paid_on_check' AND pg_get_constraintdef(oid)=$def$CHECK (((paid_on >= '1900-01-01'::date) AND (paid_on <= CURRENT_DATE)))$def$) THEN RAISE EXCEPTION 'PELAK_GARAGE_SCHEMA_MISMATCH'; END IF;
 IF (SELECT count(*) FROM public.pelak_garage_estimates)<>0 THEN RAISE EXCEPTION 'PELAK_GARAGE_BACKUP_MISMATCH'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.pelak_garage_estimates'::regclass AND conname='pelak_garage_estimates_observed_on_check' AND pg_get_constraintdef(oid)=$def$CHECK (((observed_on >= '1900-01-01'::date) AND (observed_on <= CURRENT_DATE)))$def$) THEN RAISE EXCEPTION 'PELAK_GARAGE_SCHEMA_MISMATCH'; END IF;
END $guard$;
ALTER TABLE public.pelak_garage_vehicles DROP CONSTRAINT pelak_garage_vehicles_purchase_date_check, ADD CONSTRAINT pelak_garage_vehicles_purchase_date_check CHECK (purchase_date>='1900-01-01'::date AND purchase_date<=(statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date);
ALTER TABLE public.pelak_garage_services DROP CONSTRAINT pelak_garage_services_performed_on_check, ADD CONSTRAINT pelak_garage_services_performed_on_check CHECK (performed_on>='1900-01-01'::date AND performed_on<=(statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date);
ALTER TABLE public.pelak_garage_expenses DROP CONSTRAINT pelak_garage_expenses_paid_on_check, ADD CONSTRAINT pelak_garage_expenses_paid_on_check CHECK (paid_on>='1900-01-01'::date AND paid_on<=(statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date);
ALTER TABLE public.pelak_garage_estimates DROP CONSTRAINT pelak_garage_estimates_observed_on_check, ADD CONSTRAINT pelak_garage_estimates_observed_on_check CHECK (observed_on>='1900-01-01'::date AND observed_on<=(statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date);
COMMIT;
