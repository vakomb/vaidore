-- v68: nauja rinkinio nauda - „Nemokamas pristatymas rinkiniui“ (nuolaida ship su rule.setMin, promo.js):
-- pristatymas nemokamas, kai krepšelyje yra bent 3 skirtingi to paties kvapo gaminiai. Sukuriama IŠJUNGTA - įjungiama
-- administravime: Rinkodara → Kvapo rinkiniai (arba Nuolaidos). Lentelė ir RLS - 20261201100000_promotions.sql.
insert into public.promotions (id, "on", kind, name, label, sort, rule, i18n)
values (
  'rinkinio-pristatymas', false, 'ship', 'Nemokamas pristatymas rinkiniui', 'Pristatymas rinkiniui', 2,
  '{"target":{},"setMin":3}'::jsonb,
  '{"en":{"label":"Free delivery on sets"}}'::jsonb
)
on conflict (id) do nothing;
