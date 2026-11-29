alter table public.listings
  add column if not exists engine_cc integer check (engine_cc between 1 and 20000),
  add column if not exists engine_power_hp numeric(7,2) check (engine_power_hp between 1 and 3000),
  add column if not exists body_condition text check (body_condition in ('clean','minor_paint','painted','panel_replaced','accident','unknown')),
  add column if not exists technical_condition text check (technical_condition in ('healthy','needs_service','needs_repair','unknown')),
  add column if not exists comprehensive_insurance text check (comprehensive_insurance in ('valid','expired','none','unknown')),
  add column if not exists third_party_insurance text check (third_party_insurance in ('valid','expired','none','unknown'));
notify pgrst, 'reload schema';
