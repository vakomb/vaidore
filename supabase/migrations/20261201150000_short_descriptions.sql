-- v49: trumpi, vientisi prekių aprašymai (LT ir EN) - visoms kategorijoms vienas šablonas:
--   „{Pavadinimas} - {charakteris} aromatas su {3 pagrindinių natų} natomis. {Kategorijos savybė}. {Nuotaika}.“
-- Visos natos rodomos natų bloke prekės puslapyje, todėl aprašyme - tik trys pagrindinės. Savybių kortelių po aprašymu
-- (dagtis, vaškas, flakonas…) nebėra - svarbiausia savybė įrašyta aprašyme. Senieji aprašymai išsaugomi lentelėje
-- products_desc_backup_v49 (tik serveriui, RLS be politikų).
create table if not exists products_desc_backup_v49 (
  id text primary key,
  description text,
  description_en text,
  saved_at timestamptz not null default now()
);
alter table products_desc_backup_v49 enable row level security;
insert into products_desc_backup_v49 (id, description, description_en)
select id, description, i18n->'en'->>'description' from products
on conflict (id) do nothing;

create temp table _sc (id text primary key, lt_char text, lt_keys text, lt_mood text, en_char text, en_keys text, en_mood text) on commit drop;
insert into _sc values
('amodore',   'džiugus vaisių ir gėlių',  'juodųjų serbentų, rožės ir vanilės',               'Kuria šiltą, džiugią nuotaiką.',                'a joyful fruity-floral',   'blackcurrant, rose and vanilla',        'Creates a warm, joyful mood.'),
('angedore',  'saldus gurmaniškas',       'cukraus vatos, medaus ir šokolado',                'Gaubia saldžiu, jaukiu švelnumu.',              'a sweet gourmand',         'candyfloss, honey and chocolate',       'Wraps the space in sweet, cosy softness.'),
('baccadore', 'prabangus šiltas medienos', 'šafrano, gintaro medienos ir kėnių dervos',       'Kuria prabangią, ramią šilumą.',                'a luxurious warm woody',   'saffron, amberwood and fir resin',      'Creates a luxurious, calm warmth.'),
('belladore', 'švelnus gurmaniškas',      'kriaušės, iriso ir pralinės',                      'Kuria džiugią, jaukią nuotaiką.',               'a soft gourmand',          'pear, iris and praline',                'Creates a joyful, cosy mood.'),
('chadore',   'elegantiškas medienos',    'bergamotės, kedro ir vanilės',                     'Suteikia ramybės ir elegancijos.',              'an elegant woody',         'bergamot, cedar and vanilla',           'Brings calm and elegance.'),
('cledore',   'pudrinis rožių',           'bijūno, rožės ir magnolijos',                      'Kuria švarią, moterišką nuotaiką.',             'a powdery rose',           'peony, rose and magnolia',              'Creates a clean, feminine mood.'),
('codore',    'gaivus, švarus',           'imbiero, citrinos ir mėtos',                       'Suteikia gaivumo ir energijos.',                'a fresh, clean',           'ginger, lemon and mint',                'Brings freshness and energy.'),
('creedore',  'gaivus vaisinis',          'ananaso, juodųjų serbentų ir beržo',               'Palieka švaros ir pasitikėjimo pojūtį.',        'a fresh fruity',           'pineapple, blackcurrant and birch',     'Leaves a feeling of freshness and confidence.'),
('crydore',   'šviesus gėlių',            'granato, bijūno ir lotoso',                        'Kuria gaivią, šviesią nuotaiką.',               'a luminous floral',        'pomegranate, peony and lotus',          'Creates a fresh, bright mood.'),
('deladore',  'sultingas, gaivus',        'žaliojo obuolio, agurko ir greipfruto',            'Suteikia lengvumo ir gaivos.',                  'a juicy, fresh',           'green apple, cucumber and grapefruit',  'Brings lightness and freshness.'),
('eufodore',  'egzotiškas, gaubiantis',   'juodosios orchidėjos, granato ir raudonmedžio',    'Kuria paslaptingą, šiltą nuotaiką.',            'an exotic, enveloping',    'black orchid, pomegranate and mahogany', 'Creates a mysterious, warm mood.'),
('gabidore',  'šviesus baltųjų gėlių',    'tuberozės, jazmino ir apelsinmedžio žiedų',        'Kuria šviesią, švarią nuotaiką.',               'a radiant white-floral',   'tuberose, jasmine and orange blossom',  'Creates a bright, pure mood.'),
('goodore',   'gundantis gėlių ir kakavos', 'migdolų, tuberozės ir kakavos',                  'Gaubia šiluma ir paslaptimi.',                  'a seductive floral-cocoa', 'almond, tuberose and cocoa',            'Wraps the space in warmth and mystery.'),
('invidore',  'jūrinis medienos',         'greipfruto, jūros natų ir gvajako medienos',       'Suteikia energijos ir pasitikėjimo.',           'a marine woody',           'grapefruit, sea notes and guaiac wood', 'Brings energy and confidence.'),
('jadore',    'prabangus vaisių ir gėlių', 'kriaušės, jazmino ir vanilės',                    'Kuria šviesią, švelniai elegantišką nuotaiką.', 'a luxurious fruity-floral', 'pear, jasmine and vanilla',            'Creates a bright, softly elegant mood.'),
('libradore', 'šiltas levandų ir vanilės', 'levandos, apelsinmedžio žiedų ir vanilės',        'Gaubia šiluma ir laisvės pojūčiu.',             'a warm lavender-vanilla',  'lavender, orange blossom and vanilla',  'Wraps the space in warmth and a sense of freedom.'),
('madore',    'elegantiškas citrusų ir rožių', 'apelsino, rožės ir pačiulio',                 'Suteikia elegancijos ir šviežumo.',             'an elegant citrus-rose',   'orange, rose and patchouli',            'Brings elegance and freshness.'),
('mavidore',  'švelnus gėlių',            'kaktusų žiedų, frezijos ir jazmino',               'Kuria lengvą, moterišką nuotaiką.',             'a soft floral',            'cactus flower, freesia and jasmine',    'Creates a light, feminine mood.'),
('millidore', 'šiltas prieskonių ir odos', 'raudonojo mandarino, cinamono ir odos',           'Kuria drąsią, išskirtinę nuotaiką.',            'a warm spicy-leather',     'red mandarin, cinnamon and leather',    'Creates a bold, distinctive mood.'),
('nifodore',  'klasikinis pudrinis gėlių', 'aldehidų, rožės ir santalo',                      'Kuria elegantišką, nesenstančią nuotaiką.',     'a classic powdery floral', 'aldehydes, rose and sandalwood',        'Creates an elegant, timeless mood.'),
('opiudore',  'sodrus kavos ir vanilės',  'kavos, kriaušės ir vanilės',                       'Kuria šiltą, gundančią nuotaiką.',              'a rich coffee-vanilla',    'coffee, pear and vanilla',              'Creates a warm, seductive mood.'),
('sauvadore', 'gaivus, pikantiškas',      'bergamotės, pipirų ir ambroksano',                 'Palieka švarų, energingą įspūdį.',              'a fresh, spicy',           'bergamot, pepper and ambroxan',         'Leaves a clean, energetic impression.'),
('scentdore', 'šiltas prieskonių',        'imbiero, maninkos vaisiaus ir odos',               'Kuria šiltą, elegantišką nuotaiką.',            'a warm spicy',             'ginger, maninka fruit and leather',     'Creates a warm, elegant mood.'),
('sired',     'sultingas vaisių ir gėlių', 'kriaušės, rožės ir vanilės',                      'Kuria aistringą, elegantišką nuotaiką.',        'a juicy fruity-floral',    'pear, rose and vanilla',                'Creates a passionate, elegant mood.'),
('tobadore',  'sodrus tabako ir vanilės', 'tabako lapų, kakavos ir vanilės',                  'Gaubia sodria, jaukia šiluma.',                 'a rich tobacco-vanilla',   'tobacco leaf, cocoa and vanilla',       'Wraps the space in rich, cosy warmth.'),
('vanidore',  'šiltas vanilės ir prieskonių', 'kardamono, vanilės ir santalo',                'Gaubia minkšta, jaukia šiluma.',                'a warm vanilla-spice',     'cardamom, vanilla and sandalwood',      'Wraps the space in soft, cosy warmth.'),
('waydore',   'švelnus baltųjų gėlių',    'tuberozės, jazmino ir vanilės',                    'Kuria šviesią, ramią nuotaiką.',                'a soft white-floral',      'tuberose, jasmine and vanilla',         'Creates a bright, calm mood.');

create temp table _ty (type text primary key, lt text, en text) on commit drop;
insert into _ty values
('zvakes',             'Medinė dagtis dega tolygiai ir jaukiai traška.',                              'The wooden wick burns evenly with a soft crackle.'),
('aliejai',            'Skirtas elektriniams difuzoriams ir drėkintuvams.',                           'Made for electric diffusers and humidifiers.'),
('difuzoriai',         'Lazdelės skleidžia kvapą tolygiai - be ugnies ir elektros.',                  'The reeds release the scent evenly - no flame, no electricity.'),
('purskikliai',        'Akimirksniu atgaivina orą ir tekstilę.',                                      'Instantly refreshes the air and fabrics.'),
('vaskai',             'Augalinis sojų vaškas aromalempai.',                                          'Plant-based soy wax for your wax burner.'),
('automobiliu-kvapai', '8 ml dūminio stiklo flakonas su juodo medžio kamšteliu kvepia 30-45 dienas.', 'The 8 ml smoked glass bottle with a black wood cap lasts 30-45 days.'),
('kvepalai',           'Eau de Parfum koncentracija - ilgai išlieka ant odos.','Eau de Parfum concentration for a long-lasting trail.');

update products p
   set description = p.name || ' - ' || s.lt_char || ' ' ||
         case when p.type = 'kvepalai'
              then 'kvapas ' || case coalesce(p.gender, sc.gender) when 'moterims' then 'moterims' when 'vyrams' then 'vyrams' else 'jai ir jam' end
              else 'aromatas' end ||
         ' su ' || s.lt_keys || ' natomis. ' || y.lt || ' ' || s.lt_mood,
       i18n = jsonb_set(coalesce(p.i18n, '{}'::jsonb), '{en}',
         coalesce(p.i18n->'en', '{}'::jsonb) || jsonb_build_object('description',
           coalesce(p.i18n->'en'->>'name', p.name) || ' - ' || s.en_char || ' ' ||
           case when p.type = 'kvepalai'
                then 'scent ' || case coalesce(p.gender, sc.gender) when 'moterims' then 'for women' when 'vyrams' then 'for men' else 'for everyone' end
                else 'fragrance' end ||
           ' with notes of ' || s.en_keys || '. ' || y.en || ' ' || s.en_mood))
  from _sc s, _ty y, scents sc
 where s.id = p.scent_id and sc.id = p.scent_id and y.type = p.type;

update products
   set description = 'Aromalempa MANUS - keraminė aromalempa kaitinamam vaškui ir aromatiniams aliejams: blizgios juodos skulptūrinės rankos laiko auksinį dubenėlį. Dydis - 10 × 12 cm, arbatinė žvakutė į komplektą neįeina.',
       i18n = jsonb_set(coalesce(i18n, '{}'::jsonb), '{en}', coalesce(i18n->'en', '{}'::jsonb) || jsonb_build_object('description',
         'Wax burner MANUS - a ceramic burner for wax melts and fragrance oils: glossy black sculpted hands hold a gold bowl. Size 10 × 12 cm, tealight not included.'))
 where id = 'aromalempa-manus';

update products
   set description = 'Elektrinis difuzorius Humidifier Blow - tylus difuzorius, tolygiai paskleidžiantis aromatą po visus namus. 4 l vandens talpa, veikia iki 48 val., tinka iki 150 m² patalpai, švelnus LED apšvietimas.',
       i18n = jsonb_set(coalesce(i18n, '{}'::jsonb), '{en}', coalesce(i18n->'en', '{}'::jsonb) || jsonb_build_object('description',
         'Electric diffuser Humidifier Blow - a quiet diffuser that spreads fragrance evenly throughout your home. 4 L water tank, runs up to 48 hours, suits rooms up to 150 m², with soft LED light.'))
 where id = 'elektrinis-difuzorius-humidifier-blow';
