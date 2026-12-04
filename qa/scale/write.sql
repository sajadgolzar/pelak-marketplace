\set owner random(1,15000)
\set year random(2005,2026)
BEGIN;
INSERT INTO public.listings(user_id,title,make,model,year,price,currency,country,city,vehicle_status,listing_status)
VALUES(md5('owner-'||:owner)::uuid,'synthetic benchmark','پژو','۲۰۷',:year,900000000,'IRR','Iran','رشت','ready','draft') RETURNING id AS listing_id \gset
UPDATE public.listings SET image_paths=ARRAY(SELECT 'synthetic-new/'||id||'/'||p||'.jpg' FROM generate_series(1,10) p), listing_status='published',published_at=now(),expires_at=now()+interval '30 days' WHERE id=:'listing_id';
COMMIT;
