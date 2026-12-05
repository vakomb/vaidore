# Rinkos pagal domenus (v71b)

Viena parduotuvė, vienas katalogas, vienos nuotraukos ir vienas administravimas, bet kiekvienas domenas gali turėti savo
kalbą, valiutą, kainas, pristatymą, pradžios puslapį, nuolaidas ir teisinius tekstus.

| Rinka | Domenas | Kalba be priešdėlio | Kita kalba | Valiuta | Kainos | Būsena (2026-12-05) |
| --- | --- | --- | --- | --- | --- | --- |
| LT | vaidore.lt | lietuvių | `/en/…` | EUR | kaip bazėje | išjungta (laukia DNS) |
| EU | vaidore.com | anglų | `/lt/…` | EUR | kaip bazėje | įjungta, pagrindinė |
| UK | vaidore.co.uk | anglų | `/lt/…` | GBP | bazės kaina × 0,86, iki x,49 / x,99 | išjungta (laukia DNS) |
| PL | vaidore.pl | lenkų | `/en/…` | PLN | bazės kaina × 4,449, iki x,99 | įjungta (v73) |

## Kaip veikia

1. Pirkėjas atidaro domeną. `middleware.js` (Vercel) pagal domeną parenka rinką ir parodo tos rinkos puslapius
   (`site/_m/<rinka>/`). `www.vaidore.lt` ir `vaidore.lt` - ta pati rinka; kuris iš jų pagrindinis, nustato tik Vercel
   (Settings → Domains). Rekomenduojama kaip vaidore.com: be www - "Production", www - nukreipimas į be www.
2. Pagal IP niekur automatiškai nenukreipiama. Jei pirkėjo šaliai yra kita ĮJUNGTA rinka (pvz. britas atėjo į vaidore.com, o
   vaidore.co.uk įjungta), apačioje vieną kartą pasiūloma pereiti ("Likti čia" / "Pereiti").
3. Seni lietuviški adresai (vaidore.com/zvakes/...) nukreipiami į vaidore.com/lt/zvakes/..., o kai vaidore.lt bus įjungta -
   į vaidore.lt/zvakes/...
4. Apmokant serveris (`shop`) kainas perskaičiuoja pagal rinką, Stripe sesija kuriama rinkos valiuta, užsakyme įrašoma
   rinka, valiuta ir domenas.
5. Omnibus: kiekvienos rinkos kainų istorija (`price_history`), parduotuvėje rodoma mažiausia 30 d. kaina prie akcijų.

## Kaip valdyti (administravimas → Rinkos)

- Rinkų sąrašas: kiekviena rinka, jos domenas, būsena. "Nauja rinka" - galima pridėti ir daugiau (pvz. kitai šaliai).
- Rinkos viduje:
  - Bendra - domenas, kalbos, šalys, valiuta, PVM, kainų taisyklė, jungiklis "Įjungta".
  - Pradžios puslapis - skaidrės, skyriai, plytelės, juosta (atsidaro įprasti Vitrinos ekranai su pasirinkta rinka).
  - Prekės ir kainos - paslėpti prekę šioje rinkoje, įrašyti rankinę kainą.
  - Nuolaidos - kurios nuolaidos galioja šioje rinkoje.
  - Pristatymas, Apmokėjimas, Turinys ir teisė, SEO, Marketingas ir laiškai.
- Pakeitimai saugomi į JUODRAŠTĮ. Mygtukas "Paskelbti" juos padaro matomus parduotuvėje, tada "Atnaujinti svetainę"
  (perrenka puslapius Vercel).
- Peržiūra prieš įjungiant: "Peržiūrėti kaip ..." arba adresas `https://vaidore.com/?market=uk&preview=1`
  (baigti - `?market=off`).

## Ką reikia padaryti, kad veiktų vaidore.lt ir vaidore.co.uk

1. DNS (Hostinger, kur registruoti domenai) - ATLIKTA 2026-12-05: įrašai tokie, kokius rodo Vercel → Settings → Domains
   (Vercel dabar duoda kiekvienam projektui savą A adresą, pvz. `216.198.79.1`; senas bendras `76.76.21.21` irgi veikia).
   Vercel: `vaidore.com`, `vaidore.lt`, `vaidore.co.uk` - Production; `www.vaidore.com` → 308 `vaidore.com`;
   `vaidore.eu` → 308 `vaidore.com`; `vaidore.pl` - Production (lenkų rinka, v73), `www.vaidore.pl` → 308 `vaidore.pl`.
2. Supabase → Authentication → URL Configuration - ATLIKTA: Site URL `https://vaidore.com`, Redirect URLs
   `https://vaidore.com/**`, `https://vaidore.lt/**`, `https://vaidore.co.uk/**` ir tie patys su `www.`
   (kitaip patvirtinimo ir slaptažodžio laiškų nuorodos veda į pradžią, ne į paskyrą).
3. Stripe → Settings → Payment method domains: `vaidore.lt`, `www.vaidore.lt`, `vaidore.co.uk`, `www.vaidore.co.uk` - ne
   skubu: dabar apmokama Stripe puslapyje (checkout.stripe.com jau įjungtas), reikės tik įjungus apmokėjimą parduotuvėje.
4. UK rinkai (GBP): Stripe paskyroje turi būti leidžiami mokėjimai svarais (Stripe tai leidžia automatiškai, išmokos
   konvertuojamos į EUR), o Stripe Tax - užregistruota JK, jei ten parduodama daug.
5. Administravime Rinkos → rinka → Bendra → "Įjungta" → išsaugoti → "Atnaujinti svetainę".

## Diegimas (2026-12-05)

- Migracija `20261205090000_growth.sql` (augimo įrankiai) ir `20261205120000_markets.sql` (rinkos) pritaikytos bazei.
  Rinkų migracija - be `drop ... if exists` eilučių (lentelių dar nebuvo, rezultatas tas pats). Joje pataisyta klaida:
  vaizde `price_low30` antroji `union all` dalis su `order by` turi būti skliaustuose.
- Funkcija `shop` įdiegta (v40) su rinkomis ir augimo įrankiais (`cron` maršrutas).
- Vercel: pridėti domenai vaidore.lt, vaidore.co.uk (+ www); svetainė perrinkta su rinkomis iš bazės.
- Pataisyta po sujungimo su augimo įrankiais: matavimo scenarijus ir prekių srautas imami iš tos rinkos nustatymų,
  kurios puslapiai surenkami (anksčiau visoms rinkoms - EU); `middleware.js` nebenukreipia www → be www (tai daro Vercel),
  kad nesusidarytų ratas, kai Vercel nustatyta priešingai.
- Rinkos ekrane „Pristatymas“ išsaugojus JK zoną, bendri nustatymai buvo perrašyti (šalys - tik GB, pristatymo sąrašas - JK
  kurjeriai): surinkime dingo paštomatų sąrašai, prekės puslapyje rodytas JK pristatymo terminas. Pataisyta: rinkos ekrane
  iš zonų išvesti laukai į bendrus nustatymus nerašomi, pristatymo sąrašas - rinkos turinyje; duomenys atstatyti migracija
  `20261205160000_markets_restore_shipping.sql`; paštomatų sąrašams surinkime imamos visų zonų šalys.

## Lenkija - vaidore.pl (v73, 2026-12-05)

- Kalba: lenkų be priešdėlio (`vaidore.pl/swiece/…`, `/koszyk`, `/regulamin`), anglų - `/en/…`. Lietuvių kalbos šioje rinkoje
  nėra. Administravimas lieka lietuviškas; lenkiški tekstai - produkte „Lenkų kalba (PL)“ (+ „Užpildyti automatiškai“),
  Nustatymai → „Lenkų kalba (PL)“, kolekcijose ir šeimose - PL laukai.
- Kainos: bazės kaina eurais × 4,449 (ECB kursas 2026-12-04: 1 EUR = 4,4490 PLN), suapvalinta iki x,99:

  | EUR | PLN |
  | --- | --- |
  | 4,99 € | 21,99 zł |
  | 9,99 € | 43,99 zł |
  | 12,99 € | 57,99 zł |
  | 14,99 € | 66,99 zł |
  | 19,99 € | 88,99 zł |
  | 29,99 € | 132,99 zł |

  Kursą keisti: Rinkos → Lenkija → Bendra → kainų taisyklė (kainų istorija Omnibus įrašoma automatiškai, zlotais).
- PVM 23 % (kainos su PVM). Įmonės PVM kodo nustatymuose nėra - jei parduodama Lenkijai daugiau nei 10 000 € per metus
  (visoms ES šalims kartu), reikia OSS registracijos ir Lenkijos PVM tarifo; tai sprendžia buhalteris.
- Pristatymas (tarifai siunčiant iš Lietuvos, iki 1 kg, su 21 % PVM, suapvalinta iki ,99; parduotuvėje kilmė nerašoma):

  | Būdas | Kaina | Terminas | Šaltinis |
  | --- | --- | --- | --- |
  | DPD Pickup paštomatas | 43,99 zł (9,68 €) | 2-3 d. d. | DPD Lietuva tarifai į ES, 8,00 € be PVM |
  | DPD kurjeris | 53,99 zł (12,10 €) | 2-3 d. d. | DPD Lietuva Classic į Lenkiją, 10,00 € be PVM |
  | LP Express kurjeris | 53,99 zł (11,98 €) | 3-5 d. d. | LP Express tarifai, 9,90 € be PVM - IŠJUNGTA (ta pati kaina, lėčiau, be kvepalų) |
  | Omniva | - | - | viešos kainos į Lenkiją nėra - neįtraukta |
  | InPost | - | - | iš Lietuvos nesiunčia - neįtraukta |

  Nemokamai nuo 449 zł (≈ 100 €). DPD Lenkijos paštomatų viešo sąrašo nėra - pirkėjas įrašo paštomatą ranka.
- Apmokėjimas: Stripe puslapis lenkiškai (`locale: pl`), PLN. BLIK ir Przelewy24 atsiranda patys, jei įjungti Stripe →
  Settings → Payment methods (dinaminiai mokėjimo būdai); kortelės, Apple Pay, Google Pay - kaip kitur.
- Teisiniai tekstai lenkiškai: Regulamin (sprzedawca, ceny, dostawa, odstąpienie 14 dni + wzór formularza, reklamacje,
  Omnibus, ECK Polska / rzecznik konsumentów), Polityka prywatności (RODO, UODO, cookies). Rekvizitai - iš nustatymų.
  ODR platformos nuoroda nededama - ES ODR platforma uždaryta 2025-07-20 (Reglamentas (ES) 2024/3228).

### Ką reikia padaryti savininkui

1. Stripe → Settings → Payment methods: įjungti BLIK ir Przelewy24 (PLN). Payment method domains: `vaidore.pl`,
   `www.vaidore.pl` (Apple Pay - tik jei bus apmokėjimas parduotuvėje).
2. Supabase → Authentication → URL Configuration → Redirect URLs: pridėti `https://vaidore.pl/**` ir
   `https://www.vaidore.pl/**`.
3. Teisininkui peržiūrėti lenkiškus tekstus; nuspręsti: grąžinimo siuntimo kaina (dabar - pirkėjo), lenkiški kontaktai
   (dabar - tie patys el. paštas ir telefonas), PVM / OSS. Nuo 2026-06-19 Lenkijoje privaloma sutarties atsisakymo funkcija
   „vienu paspaudimu“ (Dz.U. 2026 poz. 1244) - parduotuvėje jos dar nėra (visoms rinkoms).
4. Omniva kainą į Lenkiją (jei norima) - paklausti Omniva ir įrašyti Rinkos → Lenkija → Pristatymas.
