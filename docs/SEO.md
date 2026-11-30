# SEO - kaip veikia ir ką padaryti rankomis

## Kas daroma automatiškai (tools/build-site.mjs, v38)

- Kiekvienas adresas - atskiras statinis puslapis LT (`/…`) ir EN (`/en/…`) kalbomis: savas `<title>`, `description` (iki 160 ženklų), `canonical`, `hreflang` (lt, en, x-default = EN), Open Graph ir Twitter kortelė.
- Statinis turinys `#ssr` (H1, tekstas, prekės su nuotraukomis ir kainomis, naršymo kelias, visų skyrių nuorodos) - jį mato Google, Bing ir AI robotai be JavaScript. Su JavaScript lankytojas mato programėlės nupieštą tą patį turinį.
- Struktūriniai duomenys (schema.org JSON-LD): `OnlineStore` (+ grąžinimo politika), `WebSite`, `WebPage` / `CollectionPage` / `ItemPage`, `BreadcrumbList`, `ItemList`, `Product` su `Offer` kiekvienai talpai, pristatymo kainomis ir terminais pagal zonas, grąžinimo politika ir tikrais atsiliepimais.
- `sitemap.xml` - visi indeksuojami adresai su kalbų poromis, prekių nuotraukomis ir tikra pakeitimo data; `robots.txt` uždaro krepšelį, paskyrą, administravimą, padėką.
- Neegzistuojantis adresas grąžina tikrą 404.

Prekės, kainos ir tekstai keičiami administravime - po kito paskelbimo (deploy) jie atsiranda ir statiniuose puslapiuose.

## Google Search Console (vieną kartą, ~10 min.)

1. Atidaryti https://search.google.com/search-console → „Add property“ → **Domain** → `vaidore.com`.
2. Google duos TXT įrašą (`google-site-verification=…`). Vercel → Domains → vaidore.com → DNS Records → pridėti TXT įrašą su `@` ir ta reikšme → Search Console paspausti „Verify“.
3. Search Console → **Sitemaps** → įrašyti `sitemap.xml` → Submit.
4. **URL Inspection** → įrašyti `https://vaidore.com/` ir `https://vaidore.com/en` → „Request indexing“. Tą patį - 3-5 svarbiausioms kategorijoms (pvz. `/zvakes`, `/difuzoriai`, `/en/candles`).
5. Po 3-7 dienų patikrinti: **Pages** (kiek indeksuota), **Shopping → Product snippets / Merchant listings** (ar nėra klaidų), **Enhancements → Breadcrumbs**.

## Bing Webmaster Tools (5 min., dar ir ChatGPT paieška)

1. https://www.bing.com/webmasters → „Import from Google Search Console“ (perkels svetainę ir sitemap).
2. Įjungti **IndexNow** (Settings) - Bing greičiau sužinos apie naujas prekes.

## Google Merchant Center (nemokami prekių skelbimai Google Shopping)

1. https://merchants.google.com → sukurti paskyrą, šalis - Lietuva, svetainė - vaidore.com (patvirtinti per Search Console).
2. Products → Add products → **„Add products from your website“** (Google pats nuskaitys Product duomenis iš puslapių).
3. Pristatymas ir grąžinimas - galima importuoti iš svetainės arba suvesti: 14 d. grąžinimas, pristatymo kainos pagal zonas.

## Ką būtina užpildyti administravime

- **Nustatymai → Įmonė**: pavadinimas, įmonės kodas, PVM kodas, adresas, telefonas. Dabar ten šablonai „[Įmonės pavadinimas]“ - jie nerodomi schemose, bet Google (ir įstatymai) e-parduotuvėms reikalauja tikrų rekvizitų. Užpildžius jie automatiškai atsiras ir struktūriniuose duomenyse.
- **Socialiniai tinklai** (jei bus Instagram / Facebook) - pridėti į svetainę, tada į `OnlineStore.sameAs`.

## Dėl originalų prekių ženklų

„Įkvėpti Dior - J'adore“ rodomas aprašyme ir prekės puslapyje, bet ne `<title>`, H1 ar schemose. ES teisėje lyginamoji reklama, pristatanti prekę kaip prekės ženklo kopiją ar imitaciją, draudžiama (Direktyva 2006/114/EB 4 str. g p., ESTT byla L'Oréal prieš Bellure C-487/07). Pavadinimai kaip „JADORE“, „SAUVADORE“ yra artimi saugomiems ženklams - tai verta pasitarti su teisininku.
