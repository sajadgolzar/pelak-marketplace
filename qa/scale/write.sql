\set owner random(1,15000)
\set year random(2005,2026)
\set serial :serial + 1
BEGIN;
INSERT INTO public.listings(id,user_id,title,make,model,year,price,currency,country,city,vehicle_status,listing_status)
VALUES(md5('bench-'||:client_id||'-'||:serial)::uuid,md5('owner-'||:owner)::uuid,'synthetic benchmark','پژو','۲۰۷',:year,900000000,'IRR','Iran','رشت','ready','draft');
UPDATE public.listings SET image_paths=ARRAY(SELECT 'synthetic-new/'||id||'/'||p||'.jpg' FROM generate_series(1,10) p), listing_status='published',published_at=now(),expires_at=now()+interval '30 days' WHERE id=md5('bench-'||:client_id||'-'||:serial)::uuid;
COMMIT;
