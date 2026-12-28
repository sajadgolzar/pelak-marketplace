-- Restore the four previous constraints without deleting any row; transaction aborts if an existing Tehran-date row would violate the old UTC check.
BEGIN;
SET LOCAL lock_timeout='2s';
LOCK TABLE public.pelak_garage_vehicles, public.pelak_garage_services, public.pelak_garage_expenses, public.pelak_garage_estimates IN ACCESS EXCLUSIVE MODE;
ALTER TABLE public.pelak_garage_vehicles DROP CONSTRAINT pelak_garage_vehicles_purchase_date_check, ADD CONSTRAINT pelak_garage_vehicles_purchase_date_check CHECK (((purchase_date >= '1900-01-01'::date) AND (purchase_date <= CURRENT_DATE)));
ALTER TABLE public.pelak_garage_services DROP CONSTRAINT pelak_garage_services_performed_on_check, ADD CONSTRAINT pelak_garage_services_performed_on_check CHECK (((performed_on >= '1900-01-01'::date) AND (performed_on <= CURRENT_DATE)));
ALTER TABLE public.pelak_garage_expenses DROP CONSTRAINT pelak_garage_expenses_paid_on_check, ADD CONSTRAINT pelak_garage_expenses_paid_on_check CHECK (((paid_on >= '1900-01-01'::date) AND (paid_on <= CURRENT_DATE)));
ALTER TABLE public.pelak_garage_estimates DROP CONSTRAINT pelak_garage_estimates_observed_on_check, ADD CONSTRAINT pelak_garage_estimates_observed_on_check CHECK (((observed_on >= '1900-01-01'::date) AND (observed_on <= CURRENT_DATE)));
COMMIT;
