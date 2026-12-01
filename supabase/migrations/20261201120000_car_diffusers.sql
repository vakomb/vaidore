-- v46: nauja prekių kategorija - automobilių kvapai (automobiliu-kvapai, EN car-diffusers): 8 ml pakabinamas
-- dūminio juodo stiklo flakonas su natūralaus juodo medžio kamšteliu, 9,99 €.
-- Kiekvienam kvapui, kuris turi aromatinį aliejų (17 kvapų), - vienas automobilio kvapas, susietas su tuo pačiu kvapu (scent_id):
-- natos, šeima, lytis, originalas („Įkvėpti …“), spalvos (look) ir šūkis - iš to paties kvapo prekės (pirmiausia aliejaus,
-- tada žvakės, purškiklio, vaško, difuzoriaus, kvepalų), aprašymas - vienas šablonas LT / EN kaip kitoms kategorijoms.
-- Nuotraukų dar nėra (images = '{}') - parduotuvė rodo buteliuko piešinį (carSVG, 04-bottle.js), kol administravime
-- nebus įkeltos tikros nuotraukos.

alter table public.products drop constraint if exists products_type_check;
alter table public.products add constraint products_type_check
  check (type = any (array['kvepalai', 'difuzoriai', 'zvakes', 'aliejai', 'elektriniai-difuzoriai', 'purskikliai', 'vaskai', 'aromalempos', 'automobiliu-kvapai']));

with src as (
  select distinct on (p.scent_id) p.*
  from public.products p
  where p.scent_id is not null
    and p.type <> 'automobiliu-kvapai'
    and exists (select 1 from public.products o where o.scent_id = p.scent_id and o.type = 'aliejai')
    and p.description ~ 'Viršutinės natos - '
    and coalesce(p.i18n->'en'->>'description', '') ~ 'Top notes of'
  order by p.scent_id, array_position(array['aliejai', 'zvakes', 'purskikliai', 'vaskai', 'difuzoriai', 'kvepalai'], p.type), p.rank
), core as (
  select c.*,
    regexp_replace(c.name, '^(Kvapni žvakė|Aromatinis aliejus|Namų purškiklis|Kaitinamas vaškas|Namų kvapų difuzorius|Difuzorius)\s+', '') as nm,
    regexp_replace(split_part(c.description, ' - ', 2), '\s(aromatas|kvapas)\M.*$', '') as ch,
    (regexp_match(c.description, 'Viršutinės natos - [^.]*bazinės - [^.]*\.'))[1] as nt,
    regexp_replace(split_part(c.i18n->'en'->>'description', ' - ', 2), '\sfragrance\M.*$', '') as chen,
    (regexp_match(c.i18n->'en'->>'description', 'Top notes of [^.]*a base of [^.]*\.'))[1] as nten,
    coalesce(nullif(c.inspired_image, ''), nullif(s.inspired_image, ''),
      (select q.inspired_image from public.products q where q.scent_id = c.scent_id and coalesce(q.inspired_image, '') <> '' limit 1), '') as ii,
    row_number() over (order by c.scent_id) as n
  from src c
  join public.scents s on s.id = c.scent_id
), mood (family, lt, en) as (
  values
    ('geliu', 'Kiekviena kelionė prasideda švelniai ir elegantiškai.', 'Every journey begins softly and elegantly.'),
    ('sviezi', 'Salone visada gaivu ir švaru - lyg ką tik išvėdinus.', 'The cabin always feels fresh and clean - as if just aired out.'),
    ('medienos', 'Salone tvyro rami, pasitikinti medienos šiluma.', 'A calm, confident warmth of woods fills the cabin.'),
    ('ambros', 'Kelionėse gaubia šilta, prabangi atmosfera.', 'A warm, luxurious atmosphere surrounds every journey.'),
    ('gurmaniski', 'Kiekviena kelionė tampa šilta ir jaukia akimirka.', 'Every journey becomes a warm and cosy moment.')
)
insert into public.products (id, name, type, scent_id, conc, gender, family, tagline, description, notes, longevity, sillage, sizes, sample, look, badge, rank, stock, images, visible, inspired, inspired_image, attrs, i18n)
select 'automobilio-kvapas-' || k.scent_id, 'Automobilio kvapas ' || k.nm, 'automobiliu-kvapai', k.scent_id, 'EDP', k.gender, k.family, k.tagline,
  'Automobilio kvapas ' || k.nm || ' - ' || k.ch || ' aromatas jūsų automobiliui. ' || k.nt ||
    ' Dūminio juodo stiklo 8 ml flakonas su natūralaus juodo medžio kamšteliu: kvapas garuoja lėtai ir tolygiai iki 30-45 dienų, o jo pagrindas - aukštos koncentracijos kvapieji aliejai be pigių cheminių tirpiklių.' ||
    coalesce(' ' || m.lt, ''),
  k.notes, 3, 3, '[{"ml": 8, "price": 9.99}]'::jsonb, 0, k.look, 'Naujiena', 100 + k.n::int, null, '{}'::text[], true, k.inspired, k.ii,
  '{"days": "30-45", "glass": "Dūminis stiklas", "cap": "Juodas medis"}'::jsonb,
  jsonb_build_object('en', jsonb_build_object(
    'name', 'Car diffuser ' || k.nm,
    'tagline', k.i18n->'en'->>'tagline',
    'badge', 'New',
    'description', 'Car diffuser ' || k.nm || ' - ' || k.chen || ' fragrance for your car. ' || k.nten ||
      ' An 8 ml smoked black glass bottle with a natural black wood cap: the scent evaporates slowly and evenly for up to 30-45 days, built on highly concentrated fragrance oils with no cheap chemical solvents.' ||
      coalesce(' ' || m.en, '')))
from core k
left join mood m on m.family = k.family
on conflict (id) do update set name = excluded.name, type = excluded.type, scent_id = excluded.scent_id, gender = excluded.gender, family = excluded.family,
  tagline = excluded.tagline, description = excluded.description, notes = excluded.notes, sizes = excluded.sizes, look = excluded.look, badge = excluded.badge,
  inspired = excluded.inspired, inspired_image = excluded.inspired_image, attrs = excluded.attrs, i18n = excluded.i18n;

-- Pradžioje - skyrius „Automobilių kvapai“ po „Kaitinami vaškai“ (+ EN pavadinimas)
update public.settings set data = jsonb_set(
  jsonb_set(data, '{rails}', (
    select jsonb_agg(x order by ord) from (
      select r as x, (o * 10)::int as ord from jsonb_array_elements(data->'rails') with ordinality as t(r, o)
      union all
      select '{"id":"automobiliu-kvapai","on":true,"line":"Mėgstamas kvapas kiekvienoje kelionėje","mode":"auto","rule":{"sort":"rank","type":"automobiliu-kvapai"},"limit":12,"title":"Automobilių kvapai"}'::jsonb,
        coalesce((select (o * 10 + 5)::int from jsonb_array_elements(data->'rails') with ordinality as t(r, o) where r->>'id' = 'vaskai'), 9999)
    ) z)),
  '{i18n,en,rails,automobiliu-kvapai}', '{"title":"Car diffusers","line":"Your favourite scent on every journey"}'::jsonb)
where id = 1 and data ? 'rails' and not exists (select 1 from jsonb_array_elements(data->'rails') r where r->>'id' = 'automobiliu-kvapai');

-- Kategorijų plytelės: automobilių kvapai - prieš elektrinius difuzorius (jie lieka paskutiniai)
update public.settings set data = jsonb_set(data, '{tiles}', (
  select jsonb_agg(x order by ord) from (
    select e as x, (o * 10)::int as ord from jsonb_array_elements(data->'tiles') with ordinality as t(e, o)
    union all
    select '{"key":"automobiliu-kvapai","on":true}'::jsonb,
      coalesce((select (o * 10 - 5)::int from jsonb_array_elements(data->'tiles') with ordinality as t(e, o) where e->>'key' = 'elektriniai-difuzoriai'), 9999)
  ) z))
where id = 1 and data ? 'tiles' and not exists (select 1 from jsonb_array_elements(data->'tiles') e where e->>'key' = 'automobiliu-kvapai');
