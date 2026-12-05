-- v71b: JK rinkos „Pristatymas“ išsaugojimas administravime (klaida - 22-markets.js mkSavePatch, pataisyta) perrašė
-- BENDRUS nustatymus: settings.data.countries = ["GB"], settings.data.shipping = JK kurjerių būdai. Pasekmės: surinkime
-- 0 paštomatų (Omniva, DPD, LP Express - pagal countries), prekės puslapyje pristatymo terminas pagal JK būdus.
-- Čia - kaip buvo: countries - visų bendrų zonų šalys (zonų tvarka), shipping - Lietuvos zonos būdai (kaip 08-settings.js).
-- Rinkoms - savas shipping (nuo šiol rinkos turinio raktas, MK_CONTENT_KEYS): iš rinkos zonos (regionas, kitaip LT).

create or replace function pg_temp.vd_ship_list(zones jsonb, cc text) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', m->>'id',
      'name', case (m->>'carrier') || '.' || (m->>'kind')
        when 'omniva.locker' then 'Omniva paštomatas'
        when 'lpexpress.locker' then 'LP Express paštomatas'
        when 'dpd.locker' then 'DPD Pickup paštomatas'
        when 'omniva.courier' then 'Omniva kurjeris'
        when 'lpexpress.courier' then 'LP Express kurjeris'
        when 'dpd.courier' then 'DPD kurjeris'
        else m->>'id' end,
      'price', m->'price',
      'days', case when coalesce(m->>'days', '') = '' then '' else (m->>'days') || ' d. d.' end
    ) order by mi), '[]'::jsonb)
  from jsonb_array_elements(coalesce(zones, '[]'::jsonb)) z(zone),
       jsonb_array_elements(coalesce(z.zone->'methods', '[]'::jsonb)) with ordinality mm(m, mi)
  where z.zone->'countries' ? cc
$$;

update public.settings s
set data = s.data
  || jsonb_build_object('countries', (
       select jsonb_agg(c.cc order by z.zi, c.ci)
       from jsonb_array_elements(s.data->'zones') with ordinality z(zone, zi),
            jsonb_array_elements_text(z.zone->'countries') with ordinality c(cc, ci)))
  || jsonb_build_object('shipping', pg_temp.vd_ship_list(s.data->'zones', 'LT'))
where s.id = 1
  and jsonb_typeof(s.data->'zones') = 'array'
  and jsonb_array_length(s.data->'zones') > 1
  and s.data->'countries' = '["GB"]'::jsonb;

update public.markets mk
set content = mk.content || jsonb_build_object('shipping', pg_temp.vd_ship_list(mk.content->'zones', coalesce(nullif(mk.region, ''), 'LT')))
where jsonb_typeof(mk.content->'zones') = 'array'
  and not (mk.content ? 'shipping')
  and jsonb_array_length(pg_temp.vd_ship_list(mk.content->'zones', coalesce(nullif(mk.region, ''), 'LT'))) > 0;
