\set choice random(1,5)
\set g random(1,:seed)
BEGIN;
SET LOCAL ROLE pelak_load_guest;
\if :choice = 1
SELECT id,title,make,model,year,price,currency,city,image_paths FROM public.listings WHERE listing_status='published' ORDER BY created_at DESC,id DESC LIMIT 30;
\elif :choice = 2
SELECT id,title,make,model,price,image_paths FROM public.listings WHERE listing_status='published' AND (title ILIKE '%تویوتا%' OR make ILIKE '%تویوتا%' OR model ILIKE '%تویوتا%' OR trim ILIKE '%تویوتا%' OR city ILIKE '%تویوتا%') ORDER BY created_at DESC,id DESC LIMIT 30;
\elif :choice = 3
SELECT id,title,price,image_paths FROM public.listings WHERE listing_status='published' AND currency='IRR' AND price BETWEEN 500000000 AND 2000000000 ORDER BY price,id DESC LIMIT 30;
\elif :choice = 4
SELECT EXISTS(SELECT 1 FROM public.listings WHERE listing_status='published' AND image_paths @> ARRAY['synthetic/'||:g||'/1.jpg']);
\else
SELECT id,title,make,model,year,price FROM public.listings WHERE listing_status='published' AND country='Iran' AND make='پژو' AND model='۲۰۷' ORDER BY created_at DESC,id DESC LIMIT 30 OFFSET 90;
\endif
COMMIT;
