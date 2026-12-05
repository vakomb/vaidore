-- v73: nuolaidų užrašai lenkiškai (vaidore.pl) - pirkėjas mato prekės puslapyje, krepšelyje ir Stripe sąskaitoje.
-- Be vertimo lenkų parduotuvėje buvo rodomas lietuviškas užrašas („Kvapo rinkinys“). Kiti vertimai (en) nepaliečiami.
update public.promotions p
set i18n = coalesce(p.i18n, '{}'::jsonb) || jsonb_build_object('pl', coalesce(p.i18n -> 'pl', '{}'::jsonb) || jsonb_build_object('label', v.label))
from (values
  ('kvapo-rinkinys', 'Zestaw zapachowy'),
  ('2cbcb7b689', 'Trio świec'),
  ('rinkinio-pristatymas', 'Darmowa dostawa zestawu'),
  ('ce1c72a175', 'Darmowa dostawa'),
  ('270200292c', 'Kod rabatowy'),
  ('637a16fd77', 'Kod rabatowy')
) as v(id, label)
where p.id = v.id and coalesce(p.i18n -> 'pl' ->> 'label', '') = '';
