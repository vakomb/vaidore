-- v73: Lenkijos rinka vaidore.pl - lenkiški prekių, šeimų ir nustatymų tekstai, rinkos „pl“ nustatymai (PLN, PVM 23 %, pristatymas į Lenkiją)
-- Kalbos apribojimai ir užsakymo funkcija - 20261205170000_pl_lang.sql

-- Prekės lenkiškai - v49 šablonas: „{Pavadinimas} - {charakteris} zapach z nutami {3 natos}. {Kategorijos savybė}. {Nuotaika}.“
-- (charakteris, natos ir nuotaika - pagal bendrą kvapą; pavadinimo vardas - iš EN pavadinimo, pvz. „Scented candle JADORE“ → „Świeca zapachowa JADORE“)
with sc(id, ch, notes, mood) as (values
    ('amodore', 'radosny owocowo-kwiatowy', 'czarnej porzeczki, róży i wanilii', 'Tworzy ciepły, radosny nastrój.'),
    ('angedore', 'słodki gourmandowy', 'waty cukrowej, miodu i czekolady', 'Otula wnętrze słodką, przytulną miękkością.'),
    ('baccadore', 'luksusowy, ciepły drzewny', 'szafranu, drewna ambrowego i żywicy jodłowej', 'Wypełnia wnętrze luksusowym, spokojnym ciepłem.'),
    ('belladore', 'delikatny gourmandowy', 'gruszki, irysa i praliny', 'Tworzy radosny, przytulny nastrój.'),
    ('chadore', 'elegancki drzewny', 'bergamotki, cedru i wanilii', 'Wnosi spokój i elegancję.'),
    ('cledore', 'pudrowy różany', 'piwonii, róży i magnolii', 'Tworzy czysty, kobiecy nastrój.'),
    ('codore', 'świeży, czysty', 'imbiru, cytryny i mięty', 'Wnosi świeżość i energię.'),
    ('creedore', 'świeży owocowy', 'ananasa, czarnej porzeczki i brzozy', 'Pozostawia uczucie świeżości i pewności siebie.'),
    ('crydore', 'świetlisty kwiatowy', 'granatu, piwonii i lotosu', 'Tworzy świeży, jasny nastrój.'),
    ('deladore', 'soczysty, świeży', 'zielonego jabłka, ogórka i grejpfruta', 'Wnosi lekkość i świeżość.'),
    ('eufodore', 'egzotyczny, otulający', 'czarnej orchidei, granatu i mahoniu', 'Tworzy tajemniczy, ciepły nastrój.'),
    ('gabidore', 'promienny białokwiatowy', 'tuberozy, jaśminu i kwiatu pomarańczy', 'Tworzy jasny, czysty nastrój.'),
    ('goodore', 'uwodzicielski kwiatowo-kakaowy', 'migdałów, tuberozy i kakao', 'Otula wnętrze ciepłem i tajemnicą.'),
    ('invidore', 'morski drzewny', 'grejpfruta, nut morskich i drewna gwajakowego', 'Wnosi energię i pewność siebie.'),
    ('jadore', 'luksusowy owocowo-kwiatowy', 'gruszki, jaśminu i wanilii', 'Tworzy jasny, subtelnie elegancki nastrój.'),
    ('libradore', 'ciepły lawendowo-waniliowy', 'lawendy, kwiatu pomarańczy i wanilii', 'Otula wnętrze ciepłem i poczuciem wolności.'),
    ('madore', 'elegancki cytrusowo-różany', 'pomarańczy, róży i paczuli', 'Wnosi elegancję i świeżość.'),
    ('mavidore', 'delikatny kwiatowy', 'kwiatu kaktusa, frezji i jaśminu', 'Tworzy lekki, kobiecy nastrój.'),
    ('millidore', 'ciepły korzenno-skórzany', 'czerwonej mandarynki, cynamonu i skóry', 'Tworzy odważny, wyrazisty nastrój.'),
    ('nifodore', 'klasyczny pudrowo-kwiatowy', 'aldehydów, róży i drzewa sandałowego', 'Tworzy elegancki, ponadczasowy nastrój.'),
    ('opiudore', 'bogaty kawowo-waniliowy', 'kawy, gruszki i wanilii', 'Tworzy ciepły, uwodzicielski nastrój.'),
    ('sauvadore', 'świeży, korzenny', 'bergamotki, pieprzu i ambroksanu', 'Pozostawia wrażenie czystości i energii.'),
    ('scentdore', 'ciepły korzenny', 'imbiru, owocu maninka i skóry', 'Tworzy ciepły, elegancki nastrój.'),
    ('sired', 'soczysty owocowo-kwiatowy', 'gruszki, róży i wanilii', 'Tworzy namiętny, elegancki nastrój.'),
    ('tobadore', 'bogaty tytoniowo-waniliowy', 'liści tytoniu, kakao i wanilii', 'Otula wnętrze bogatym, przytulnym ciepłem.'),
    ('vanidore', 'ciepły waniliowo-korzenny', 'kardamonu, wanilii i drzewa sandałowego', 'Otula wnętrze miękkim, przytulnym ciepłem.'),
    ('waydore', 'delikatny białokwiatowy', 'tuberozy, jaśminu i wanilii', 'Tworzy jasny, spokojny nastrój.')
), ty(type, pre, sent) as (values
    ('aliejai', 'Olejek zapachowy', 'Przeznaczony do dyfuzorów elektrycznych i nawilżaczy powietrza.'),
    ('automobiliu-kvapai', 'Zapach do samochodu', 'Flakon z przydymionego szkła 8 ml z zakrętką z czarnego drewna wystarcza na 30-45 dni.'),
    ('difuzoriai', 'Dyfuzor zapachowy', 'Patyczki równomiernie uwalniają zapach - bez ognia i bez prądu.'),
    ('purskikliai', 'Spray do pomieszczeń', 'Natychmiast odświeża powietrze i tkaniny.'),
    ('vaskai', 'Wosk zapachowy', 'Roślinny wosk sojowy do kominka zapachowego.'),
    ('zvakes', 'Świeca zapachowa', 'Drewniany knot pali się równomiernie z delikatnym trzaskiem.')
), tg(lt, pl) as (values
    ('Aldehidai, rožė ir jazminas', 'Aldehydy, róża i jaśmin'),
    ('Ananasas, beržas ir ąžuolo samanos', 'Ananas, brzoza i mech dębowy'),
    ('Apelsinas, rožė ir pačiulis', 'Pomarańcza, róża i paczula'),
    ('Aštrus kardamonas, kreminė vanilė ir šiltas santalas', 'Pikantny kardamon, kremowa wanilia i ciepłe drzewo sandałowe'),
    ('Bergamotė, levanda ir kedras', 'Bergamotka, lawenda i cedr'),
    ('Bergamotė, tuberozė ir kreminė vanilė', 'Bergamotka, tuberoza i kremowa wanilia'),
    ('Bergamotė, tuberozė ir vanilė', 'Bergamotka, tuberoza i wanilia'),
    ('Bergamotė, vetiveris ir tonkos pupelės', 'Bergamotka, wetyweria i fasolka tonka'),
    ('Bijūnas, ličiai ir pudrinė rožė', 'Piwonia, liczi i pudrowa róża'),
    ('Citrina, ąžuolo samanos ir muskusas', 'Cytryna, mech dębowy i piżmo'),
    ('Cukraus vata, medus ir pačiulis', 'Wata cukrowa, miód i paczula'),
    ('Gaivi bergamotė, levanda ir kedras', 'Rześka bergamotka, lawenda i cedr'),
    ('Granatas, bijūnas ir magnolija', 'Granat, piwonia i magnolia'),
    ('Granatas, juodoji orchidėja ir raudonmedis', 'Granat, czarna orchidea i mahoń'),
    ('Imbieras, maninkos vaisius ir oda', 'Imbir, owoc maninka i skóra'),
    ('Imbieras, mėta ir gintaras', 'Imbir, mięta i ambra'),
    ('Irisas, pralinė ir vanilė', 'Irys, pralina i wanilia'),
    ('Juodieji serbentai, abrikosas ir vanilė', 'Czarna porzeczka, morela i wanilia'),
    ('Jūros natos, lauras ir pačiulis', 'Nuty morskie, laur i paczula'),
    ('Jūros natos, lauro lapai ir pačiulis', 'Nuty morskie, liście laurowe i paczula'),
    ('Kaktusų žiedai, rožių pumpurai ir kedras', 'Kwiat kaktusa, pąki róży i cedr'),
    ('Kava, jazminas ir vanilė', 'Kawa, jaśmin i wanilia'),
    ('Keraminė aromalempa vaškui ir aliejams', 'Ceramiczny kominek do wosków i olejków'),
    ('Kriaušė, ilang ilangas ir jazminas', 'Gruszka, ylang-ylang i jaśmin'),
    ('Kriaušė, juodieji serbentai ir rožė', 'Gruszka, czarna porzeczka i róża'),
    ('Levanda, apelsinmedžio žiedai ir vanilė', 'Lawenda, kwiat pomarańczy i wanilia'),
    ('Mandarinas, cinamonas ir oda', 'Mandarynka, cynamon i skóra'),
    ('Migdolai, tuberozė ir kakava', 'Migdały, tuberoza i kakao'),
    ('Sultingi juodieji serbentai ir rožių žiedlapiai', 'Soczysta czarna porzeczka i płatki róży'),
    ('Sultingi mandarinai, pikantiškas cinamonas ir rafinuota oda', 'Soczysta mandarynka, pikantny cynamon i wyrafinowana skóra'),
    ('Tabako lapai, tonkos pupelės ir džiovinti vaisiai', 'Liście tytoniu, fasolka tonka i suszone owoce'),
    ('Tuberozė, jazminas ir apelsinmedžio žiedai', 'Tuberoza, jaśmin i kwiat pomarańczy'),
    ('Tylus aromato difuzorius su apšvietimu', 'Cichy dyfuzor zapachowy z podświetleniem'),
    ('Šafranas, gintaro mediena ir kėnių derva', 'Szafran, drewno ambrowe i żywica jodłowa'),
    ('Žaliasis obuolys, agurkas ir magnolija', 'Zielone jabłko, ogórek i magnolia')
), tr as (
  select p.id,
    case
      when p.type = 'kvepalai' then jsonb_build_object(
        'description', split_part(p.i18n -> 'en' ->> 'description', ' - ', 1) || ' - ' || sc.ch || ' zapach '
          || case when p.i18n -> 'en' ->> 'description' like '%for everyone%' then 'unisex'
                  when p.i18n -> 'en' ->> 'description' like '%for women%' then 'dla kobiet' else 'dla mężczyzn' end
          || ' z nutami ' || sc.notes || '. Stężenie Eau de Parfum zapewnia długotrwały ślad. ' || sc.mood)
      else jsonb_build_object(
        'name', ty.pre || ' ' || regexp_replace(p.i18n -> 'en' ->> 'name', '^(Fragrance oil|Car diffuser|Reed diffuser|Room spray|Wax melt|Scented candle) ', ''),
        'description', ty.pre || ' ' || regexp_replace(p.i18n -> 'en' ->> 'name', '^(Fragrance oil|Car diffuser|Reed diffuser|Room spray|Wax melt|Scented candle) ', '')
          || ' - ' || sc.ch || ' zapach z nutami ' || sc.notes || '. ' || ty.sent || ' ' || sc.mood)
    end || case when tg.pl is not null then jsonb_build_object('tagline', tg.pl) else '{}'::jsonb end as j
  from public.products p
  join sc on sc.id = p.scent_id
  left join ty on ty.type = p.type
  left join tg on tg.lt = p.tagline
  where p.type = 'kvepalai' or ty.type is not null
)
update public.products p
set i18n = coalesce(p.i18n, '{}'::jsonb) || jsonb_build_object('pl', coalesce(p.i18n -> 'pl', '{}'::jsonb) || tr.j)
from tr
where p.id = tr.id;

-- Prekės be bendro kvapo (aromalempa, elektrinis difuzorius)
update public.products p
set i18n = coalesce(p.i18n, '{}'::jsonb) || jsonb_build_object('pl', coalesce(p.i18n -> 'pl', '{}'::jsonb) || v.j)
from (values
  ('aromalempa-manus', '{"tagline": "Ceramiczny kominek do wosków i olejków", "name": "Kominek do wosków MANUS", "description": "Kominek do wosków MANUS - ceramiczny kominek do wosków zapachowych i olejków: błyszczące czarne rzeźbione dłonie trzymają złotą miseczkę. Wymiary 10 × 12 cm, podgrzewacz (tealight) nie jest dołączony."}'::jsonb),
  ('elektrinis-difuzorius-humidifier-blow', '{"tagline": "Cichy dyfuzor zapachowy z podświetleniem", "name": "Dyfuzor elektryczny Humidifier Blow", "description": "Dyfuzor elektryczny Humidifier Blow - cichy dyfuzor, który równomiernie rozprowadza zapach w całym domu. Zbiornik na wodę 4 l, działa do 48 godzin, sprawdzi się w pomieszczeniach do 150 m², z delikatnym podświetleniem LED."}'::jsonb)
) as v(id, j)
where p.id = v.id;

-- Kvapų šeimos lenkiškai
update public.families f
set i18n = coalesce(f.i18n, '{}'::jsonb) || jsonb_build_object('pl', v.j)
from (values
  ('ambros', '{"name": "Ambrowe", "hint": "Ambra, kadzidło, przyprawy"}'::jsonb),
  ('geliu', '{"name": "Kwiatowe", "hint": "Róża, jaśmin, piwonia"}'::jsonb),
  ('gurmaniski', '{"name": "Gourmand", "hint": "Wanilia, miód, kakao"}'::jsonb),
  ('medienos', '{"name": "Drzewne", "hint": "Cedr, drzewo sandałowe, wetyweria"}'::jsonb),
  ('sviezi', '{"name": "Świeże", "hint": "Cytrusy, nuty morskie, zieleń"}'::jsonb)
) as v(id, j)
where f.id = v.id;

-- Nustatymų (pradžia, skyriai, istorija, plytelės, juosta) vertimai - settings.data.i18n.pl
update public.settings
set data = jsonb_set(data, '{i18n}', coalesce(data -> 'i18n', '{}'::jsonb) || jsonb_build_object('pl', '{"hero": {"text": "Tytoń, wanilia i kakao - najcieplejszy zapach sezonu.", "eyebrow": "Kolekcja zimowa"}, "rails": {"q1m9ne": {"title": "Świece zapachowe", "line": "Przytulny wieczór ze świecą zapachową"}, "unisex": {"title": "Olejki zapachowe", "line": "Do dyfuzorów elektrycznych"}, "vaskai": {"title": "Woski zapachowe", "line": "Topią się i długo pachną"}, "vyrams": {"title": "Dyfuzory z patyczkami", "line": "Najprostszy sposób na długotrwały zapach w domu"}, "moterims": {"title": "Perfumy", "line": "Inspirowane najsłynniejszymi markami świata"}, "naujienos": {"title": "Nowości"}, "nuolaidos": {"title": "PROMOCJE", "line": "Oferty tylko przez ograniczony czas"}, "purskikliai": {"title": "Spraye do pomieszczeń", "line": "Zapach w mgnieniu oka - w powietrzu i na tkaninach"}, "automobiliu-kvapai": {"title": "Zapachy do samochodu", "line": "Ulubiony zapach w każdej podróży"}}, "story": {"title": "Nasza historia", "text": "Vaidore narodziło się z prostej myśli: ulubiony zapach powinien towarzyszyć Ci nie tylko na skórze, ale też w domu. Każdy nasz zapach jest inspirowany znanymi perfumami, a nuty opisujemy tak, by można je było zrozumieć bez słownika perfumiarza."}, "tiles": {"zvakes": {"title": "Świece"}, "elektriniai-difuzoriai": {"title": "Dyfuzory elektryczne"}, "automobiliu-kvapai": {"title": "Zapachy do auta"}}, "topbar": {"returns": {"text": "Zwrot w ciągu *14 dni* · Bezpieczna płatność", "short": "Zwrot w ciągu *14 dni*"}, "dispatch": {"text": "Wysyłka w ciągu *1-2 dni roboczych*", "short": "Wysyłka w *1-2 dni robocze*"}}, "tagline": "Zapachy do domu inspirowane luksusowymi perfumami: świece, dyfuzory, olejki i spraye do pomieszczeń. Ulubiony zapach w całym domu.", "dispatch": "1-2 dni robocze", "inspired": {"note": "Znaki towarowe należą do ich właścicieli. Vaidore nie jest z nimi powiązane - nazwa wskazuje jedynie kierunek zapachu."}, "discovery": {"name": "Zestaw próbek", "text": "Dowolne 5 zapachów po 2 ml - wypróbuj je w domu, w swoim tempie."}}'::jsonb), true)
where id = 1;

-- Augimo įrankiai rinkai „pl“ (kaip UK - išjungti, įjungiami administravime)
update public.settings
set data = jsonb_set(data, '{growth}',
  jsonb_set(coalesce(data -> 'growth', '{}'::jsonb), '{markets}',
    coalesce(data -> 'growth' -> 'markets', '{}'::jsonb) || jsonb_build_object('pl', coalesce(data -> 'growth' -> 'markets' -> 'pl', '{"ids": {}, "tools": {"usp": {"on": false}, "stickyBuy": {"on": false}}}'::jsonb)), true), true)
where id = 1;

-- Rinka „pl“: vaidore.pl, lenkų kalba (be priešdėlio) + anglų (/en/…), PLN, PVM 23 % (kainose), kainos EUR × 4,449 (ECB 2026-12-04) → x,99 zł
update public.markets m
set name = 'Poland',
    domain = 'vaidore.pl',
    aliases = '{}',
    region = 'PL',
    locales = '{pl,en}',
    default_locale = 'pl',
    currency = 'PLN',
    countries = '{PL}',
    vat_rate = 23,
    prices_incl_vat = true,
    pricing = '{"rate": 4.449, "round": "99"}'::jsonb,
    content = (coalesce(m.content, '{}'::jsonb) || '{"zones": [{"id": "pl", "countries": ["PL"], "freeFrom": 449, "methods": [{"id": "dpd-locker", "kind": "locker", "carrier": "dpd", "price": 43.99, "days": "2-3", "perfume": true}, {"id": "dpd", "kind": "courier", "carrier": "dpd", "price": 53.99, "days": "2-3", "perfume": true}, {"id": "lpexpress-courier", "kind": "courier", "carrier": "lpexpress", "price": 53.99, "days": "3-5", "perfume": false, "on": false}]}], "shipping": [{"id": "dpd-locker", "name": "DPD Pickup paštomatas", "price": 43.99, "days": "2-3 d. d."}, {"id": "dpd", "name": "DPD kurjeris", "price": 53.99, "days": "2-3 d. d."}], "freeShippingFrom": 449, "dispatch": "1-2 d. d."}'::jsonb)
      || jsonb_build_object(
        'gift', coalesce(m.content -> 'gift', '{}'::jsonb) || '{"price": 8.99}'::jsonb,
        'topbar', coalesce(m.content -> 'topbar', '{"on": false}'::jsonb) || jsonb_build_object('items', '[{"id": "free", "on": true, "text": "Nemokamas pristatymas nuo *449 zł*", "short": "Nemokamai nuo *449 zł*"}, {"id": "dispatch", "on": true, "text": "Išsiunčiame per *1-2 d. d.*", "short": "Išsiunčiame per *1-2 d. d.*"}, {"id": "returns", "on": false, "text": "Grąžinimas per *14 d.* · Saugus apmokėjimas", "short": "Grąžinimas per *14 d.*"}]'::jsonb),
        'i18n', coalesce(m.content -> 'i18n', '{}'::jsonb) || jsonb_build_object(
          'pl', coalesce(m.content -> 'i18n' -> 'pl', '{}'::jsonb) || '{"topbar": {"free": {"text": "Darmowa dostawa od *449 zł*", "short": "Darmowa dostawa od *449 zł*"}, "dispatch": {"text": "Wysyłka w ciągu *1-2 dni roboczych*", "short": "Wysyłka w *1-2 dni robocze*"}, "returns": {"text": "Zwrot w ciągu *14 dni* · Bezpieczna płatność", "short": "Zwrot w ciągu *14 dni*"}}, "shipping": {"dpd-locker": {"name": "Automat paczkowy DPD Pickup", "days": "2-3 dni robocze"}, "dpd": {"name": "Kurier DPD", "days": "2-3 dni robocze"}}, "dispatch": "1-2 dni robocze"}'::jsonb,
          'en', coalesce(m.content -> 'i18n' -> 'en', '{}'::jsonb) || '{"topbar": {"free": {"text": "Free delivery over *449 zł*", "short": "Free over *449 zł*"}, "dispatch": {"text": "Dispatched within *1-2 business days*", "short": "Dispatched within *1-2 business days*"}, "returns": {"text": "*14-day* returns · Secure payment", "short": "*14-day* returns"}}, "shipping": {"dpd-locker": {"name": "DPD Pickup parcel locker", "days": "2-3 business days"}, "dpd": {"name": "DPD courier", "days": "2-3 business days"}}}'::jsonb)),
    active = true,
    published_at = now(),
    updated_at = now()
where m.code = 'pl';
