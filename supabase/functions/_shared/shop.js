// Vaidore serverio logika - bendra visoms Supabase Edge Functions (Deno) ir testams (Node: tools/test-api.mjs).
// Grynas JS: tik fetch ir Web Crypto; aplinkos kintamieji perduodami (env), todėl veikia ir be Deno.
// Paslaptys - tik Supabase → Edge Functions → Secrets (niekada repozitorijoje):
//   STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, (nebūtina) RESEND_API_KEY, MAIL_FROM, ORDER_EMAIL_TO, SITE_URL,
//   GITHUB_TOKEN + GITHUB_REPO (svetainės perrinkimui), VERCEL_DEPLOY_HOOK.
// SUPABASE_URL ir raktai (SUPABASE_SECRET_KEYS / SUPABASE_SERVICE_ROLE_KEY, SUPABASE_PUBLISHABLE_KEYS / SUPABASE_ANON_KEY) - suteikia Supabase.

import { normPromo, priceCart, promoLive, promoCode } from "./promo.js";
import { mkNorm, mkSettings, mkSizes, mkSample } from "./market.js";
import { createGrowth } from "./growth.js"; // v71: augimo įrankiai

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
};
export const json = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const SAMPLE_ML = 2;
// Prekių tipai (v15) - tie patys kaip TYPES (src/scripts/app/03-catalog.js): Stripe aprašymui ir nuorodoms
const TYPE_ONE = {
  difuzoriai: "Namų kvapų difuzorius",
  zvakes: "Kvapni žvakė",
  aliejai: "Aromatinis aliejus",
  "elektriniai-difuzoriai": "Elektrinis difuzorius",
  purskikliai: "Namų purškiklis",
  "automobiliu-kvapai": "Automobilio kvapas",
  vaskai: "Kaitinamas vaškas",
  aromalempos: "Aromalempa"
};
// Su alkoholiu (degus skystis): kvepalai ir namų purškikliai (v34) - būdai su perfume: false negalimi
const ALCOHOL = p => !TYPE_ONE[p.type] || p.type === "purskikliai";
const typePath = p => (TYPE_ONE[p.type] ? p.type : "kvepalai");
// v33e: pirkėjo kalba (lt / en / pl - v73) - Stripe langas, nuorodos, laiškai pirkėjui, klaidos. Savininkui - visada lietuviškai.
// Angliški ir lenkiški adresai - kaip src/i18n/routes.json (test-api.mjs tikrina, kad sutampa)
export const LANGS = ["lt", "en", "pl"];
export const langOf = v => (LANGS.includes(v) ? v : "lt");
export const EN_PATHS = {
  kvepalai: "perfumes",
  zvakes: "candles",
  aliejai: "fragrance-oils",
  difuzoriai: "reed-diffusers",
  "elektriniai-difuzoriai": "electric-diffusers",
  purskikliai: "room-sprays",
  "automobiliu-kvapai": "car-diffusers",
  vaskai: "wax-melts",
  aromalempos: "wax-burners"
};
// v73: lenkiški prekių tipų adresai (vaidore.pl/swiece/x)
export const PL_PATHS = {
  kvepalai: "perfumy",
  zvakes: "swiece",
  aliejai: "olejki-zapachowe",
  difuzoriai: "dyfuzory",
  "elektriniai-difuzoriai": "dyfuzory-elektryczne",
  purskikliai: "spraye-do-pomieszczen",
  "automobiliu-kvapai": "zapachy-do-samochodu",
  vaskai: "woski-zapachowe",
  aromalempos: "kominki-do-woskow"
};
const TYPE_PATHS = { en: EN_PATHS, pl: PL_PATHS };
const PAGE_PATHS = {
  en: { aciu: "thank-you", krepselis: "cart", "paskyra/uzsakymai": "account/orders", naujienlaiskis: "newsletter", salygos: "terms", privatumas: "privacy", "": "" },
  pl: { aciu: "dziekujemy", krepselis: "koszyk", "paskyra/uzsakymai": "konto/zamowienia", naujienlaiskis: "newsletter", salygos: "regulamin", privatumas: "polityka-prywatnosci", "": "" }
};
const pathFor = (lang, lt) => (PAGE_PATHS[lang] ? `${lang}/${PAGE_PATHS[lang][lt] ?? lt}`.replace(/\/$/, "") : lt);
// v71: viešas adresas rinkoje - numatytoji rinkos kalba be priešdėlio (vaidore.com/thank-you, vaidore.com/lt/aciu, vaidore.lt/aciu,
// v73 - vaidore.pl/dziekujemy, vaidore.pl/en/thank-you)
export const pubPath = (lang, lt, def = "lt") => {
  const p = pathFor(lang, lt);
  if (def === "lt") return p;
  if (lang === def) return p.replace(new RegExp(`^${lang}(\\/|$)`), "");
  return lang === "lt" ? (p ? `lt/${p}` : "lt") : p;
};
const productPath = (lang, p) => (TYPE_PATHS[lang] ? `${lang}/${TYPE_PATHS[lang][typePath(p)]}/${p.id}` : `${typePath(p)}/${p.id}`);
const TYPE_ONE_PL = { difuzoriai: "Dyfuzor zapachowy", zvakes: "Świeca zapachowa", aliejai: "Olejek zapachowy", "elektriniai-difuzoriai": "Dyfuzor elektryczny", purskikliai: "Spray do pomieszczeń", "automobiliu-kvapai": "Zapach do samochodu", vaskai: "Wosk zapachowy", aromalempos: "Kominek do wosków" };
const TYPE_ONE_EN = { difuzoriai: "Reed diffuser", zvakes: "Scented candle", aliejai: "Fragrance oil", "elektriniai-difuzoriai": "Electric diffuser", purskikliai: "Room spray", "automobiliu-kvapai": "Car diffuser", vaskai: "Wax melt", aromalempos: "Wax burner" };
export const TXT = {
  lt: {
    sample: "mėginukas 2 ml",
    pcs: "1 vnt.",
    gift: "Dovanų pakavimas",
    free: "{name} - nemokamai",
    locker: "Paštomatas",
    changeShip: "Keisti pristatymo būdą",
    trustNote: "Saugus apmokėjimas • Išsiuntimas per {days} d. d.",
    "omniva.locker": "Omniva paštomatas",
    "lpexpress.locker": "LP Express paštomatas",
    "dpd.locker": "DPD Pickup paštomatas",
    "omniva.courier": "Omniva kurjeris iki durų",
    "lpexpress.courier": "LP Express kurjeris iki durų",
    "dpd.courier": "DPD kurjeris iki durų",
    no_country: "Pasirinkite pristatymo šalį",
    bad_method: "Pasirinkite pristatymo būdą",
    method_perfume: "Šiuo būdu kvepalų siųsti negalime (juose yra alkoholio) - pasirinkite kitą",
    locker_needed: "Pasirinkite paštomatą",
    bad_qty: "Neteisingas kiekis",
    disc_invalid: "Atradimų rinkinyje turi būti skirtingi kvapai - atnaujinkite puslapį",
    disc_out: "{name} laikinai išparduotas - pakeiskite rinkinį",
    stale_item: "Krepšelyje yra nebegaliojanti prekė - atnaujinkite puslapį",
    out_of_stock: "{name} laikinai išparduotas - pašalinkite jį iš krepšelio",
    low_stock: "{name}: liko tik {n} vnt.",
    empty_cart: "Krepšelis tuščias",
    payments_off: "Apmokėjimas dar neįjungtas",
    stripe_error: "Stripe klaida",
    stripe_unreachable: "Stripe nepasiekiamas",
    code_invalid: "Tokio nuolaidos kodo nėra arba jis nebegalioja",
    review_product: "Prekė nerasta - atnaujinkite puslapį",
    review_rating: "Pasirinkite įvertinimą žvaigždutėmis",
    review_name: "Įrašykite vardą",
    review_short: "Parašykite bent kelis žodžius (ne mažiau 10 ženklų)",
    review_email: "Patikrinkite el. pašto adresą",
    review_links: "Atsiliepime negali būti nuorodų",
    review_wait: "Per greitai - palaukite akimirką ir bandykite dar kartą",
    review_limit: "Per daug atsiliepimų per trumpą laiką - pabandykite vėliau",
    review_photos_max: "Daugiausia 5 nuotraukos",
    review_photo_bad: "Nuotraukos nepavyko priimti - tinka JPG, PNG ar WebP iki 1,5 MB",
    gift_invalid: "Dovana krepšelyje nebegalioja - atnaujinkite krepšelį",
    giftItem: "Dovana",
    wasPrice: "Buvo {sum}",
    hello: "Sveiki",
    creditSubject: "{shop}: mėginukų kaina grąžinta - kodas {code}",
    creditBody: "<p>Ačiū, kad renkatės {shop}!</p><p>Mėginukų kainą grąžiname: įveskite kodą <b style=\"font-size:18px\">{code}</b> apmokėdami buteliuką - nuolaida {amount}, galioja iki {until}.</p>",
    toShop: "Į parduotuvę",
    shipSubject: "{shop}: užsakymas {ref} išsiųstas",
    shipBody: "Jūsų užsakymas <b>{ref}</b> išsiųstas",
    tracking: "Siuntos numeris",
    myOrders: "Mano užsakymai",
    restockSubject: "{name} - vėl turime",
    restockBody: "Kvapas <b>{name}</b>, kurio laukėte, vėl prekyboje.",
    view: "Peržiūrėti",
    welcomeSubject: "Sveiki prisijungę prie {shop}!",
    welcomeBody: "Ačiū, kad užsiprenumeravote. Pirmi sužinosite apie naujus kvapus ir nuolaidas - laiškų siunčiame retai.",
    browse: "Peržiūrėti kvapus",
    visit: "Apsilankyti {shop}",
    newsFoot: "Gavote šį laišką, nes užsiprenumeravote {shop} naujienlaiškį.",
    unsubscribe: "Atsisakyti",
    termsAccept: "Sutinku su [pirkimo sąlygomis]({url}) ir [privatumo politika]({privacy})",
    termsNote: "Apmokėdami sutinkate su [pirkimo sąlygomis]({url}) ir [privatumo politika]({privacy}). Nepatikusią prekę galite grąžinti per {days} d.",
    confirmSubject: "{shop}: užsakymas {ref} gautas",
    confirmHead: "Ačiū už užsakymą!",
    confirmBody: "Gavome jūsų apmokėjimą. Užsakymą <b>{ref}</b> supakuosime ir išsiųsime per {days} d. d., o kai siunta iškeliaus, atsiųsime siuntos numerį.",
    item: "Prekė",
    qty: "Kiekis",
    sum: "Suma",
    shippingLbl: "Pristatymas",
    totalLbl: "Iš viso",
    vatLbl: "iš jų PVM",
    vatIncl: "Kainos nurodytos su PVM.",
    deliverTo: "Pristatymo vieta",
    giftLbl: "Dovanų pakavimas",
    giftNote: "Rašteliukas",
    creditHead: "Mėginukų kainą grąžiname",
    creditLine: "Įveskite kodą <b style=\"font-size:17px\">{code}</b> apmokėdami buteliuką - nuolaida {amount}, galioja iki {until}.",
    receiptNote: "Kvitą atskiru laišku atsiunčia mokėjimų partneris Stripe.",
    questions: "Klausimai? Tiesiog atsakykite į šį laišką.",
    terms: "Pirkimo sąlygos",
    payFailedSubject: "{shop}: mokėjimas nepavyko",
    payFailedBody: "Deja, jūsų mokėjimas nepavyko, todėl užsakymas nepateiktas ir pinigai nenuskaičiuoti. Prekės laukia krepšelyje - pabandykite dar kartą kitu mokėjimo būdu.",
    toCart: "Grįžti į krepšelį",
    refundSubject: "{shop}: grąžinome {amount} už užsakymą {ref}",
    refundBody: "Grąžinome <b>{amount}</b> už užsakymą <b>{ref}</b>. Pinigai į jūsų sąskaitą grįš per 5-10 darbo dienų (priklauso nuo banko).",
    refundAll: "Užsakymas atšauktas, grąžinta visa suma."
  },
  en: {
    sample: "2 ml sample",
    pcs: "1 pc",
    gift: "Gift wrapping",
    free: "{name} - free",
    locker: "Parcel locker",
    changeShip: "Change delivery method",
    trustNote: "Secure payment • Ships in {days} business days",
    "omniva.locker": "Omniva parcel locker",
    "lpexpress.locker": "LP Express parcel locker",
    "dpd.locker": "DPD Pickup parcel locker",
    "omniva.courier": "Omniva courier to your door",
    "lpexpress.courier": "LP Express courier to your door",
    "dpd.courier": "DPD courier to your door",
    no_country: "Please choose your delivery country",
    bad_method: "Please choose a delivery method",
    method_perfume: "We can't ship perfume with this method (it contains alcohol) - please choose another",
    locker_needed: "Please choose a parcel locker",
    bad_qty: "Invalid quantity",
    disc_invalid: "The discovery set must contain different fragrances - please refresh the page",
    disc_out: "{name} is temporarily sold out - please change your set",
    stale_item: "Your bag contains an item that is no longer available - please refresh the page",
    out_of_stock: "{name} is temporarily sold out - please remove it from your bag",
    low_stock: "{name}: only {n} left",
    empty_cart: "Your bag is empty",
    payments_off: "Payments are not enabled yet",
    stripe_error: "Payment error",
    stripe_unreachable: "Payment service unavailable",
    code_invalid: "This discount code doesn't exist or has expired",
    review_product: "Product not found - please refresh the page",
    review_rating: "Please choose a star rating",
    review_name: "Please enter your name",
    review_short: "Please write a few words (at least 10 characters)",
    review_email: "Please check your email address",
    review_links: "Reviews can't contain links",
    review_wait: "Too fast - please wait a moment and try again",
    review_limit: "Too many reviews in a short time - please try again later",
    review_photos_max: "Up to 5 photos",
    review_photo_bad: "We couldn't accept a photo - use JPG, PNG or WebP up to 1.5 MB",
    gift_invalid: "The gift in your bag is no longer valid - please refresh your bag",
    giftItem: "Gift",
    wasPrice: "Was {sum}",
    hello: "Hello",
    creditSubject: "{shop}: your sample refund code {code}",
    creditBody: "<p>Thank you for choosing {shop}!</p><p>We're refunding the price of your samples: enter the code <b style=\"font-size:18px\">{code}</b> when you buy a full bottle - {amount} off, valid until {until}.</p>",
    toShop: "Visit the shop",
    shipSubject: "{shop}: order {ref} has been shipped",
    shipBody: "Your order <b>{ref}</b> has been shipped",
    tracking: "Tracking number",
    myOrders: "My orders",
    restockSubject: "{name} - back in stock",
    restockBody: "<b>{name}</b>, which you were waiting for, is back in stock.",
    view: "View",
    welcomeSubject: "Welcome to {shop}!",
    welcomeBody: "Thank you for subscribing. You'll be the first to hear about new fragrances and offers - we email rarely.",
    browse: "Explore our fragrances",
    visit: "Visit {shop}",
    newsFoot: "You're receiving this email because you subscribed to the {shop} newsletter.",
    unsubscribe: "Unsubscribe",
    termsAccept: "I agree to the [terms of sale]({url}) and [privacy policy]({privacy})",
    termsNote: "By paying you agree to our [terms of sale]({url}) and [privacy policy]({privacy}). You can return items within {days} days.",
    confirmSubject: "{shop}: order {ref} received",
    confirmHead: "Thank you for your order!",
    confirmBody: "We've received your payment. We'll pack and ship order <b>{ref}</b> within {days} business days and email you the tracking number once it's on its way.",
    item: "Item",
    qty: "Qty",
    sum: "Total",
    shippingLbl: "Delivery",
    totalLbl: "Total",
    vatLbl: "incl. VAT",
    vatIncl: "Prices include VAT.",
    deliverTo: "Delivery to",
    giftLbl: "Gift wrapping",
    giftNote: "Note",
    creditHead: "Your samples are on us",
    creditLine: "Enter the code <b style=\"font-size:17px\">{code}</b> when you buy a full bottle - {amount} off, valid until {until}.",
    receiptNote: "Your receipt is sent separately by our payment partner Stripe.",
    questions: "Questions? Just reply to this email.",
    terms: "Terms of sale",
    payFailedSubject: "{shop}: your payment didn't go through",
    payFailedBody: "Unfortunately your payment failed, so the order wasn't placed and you haven't been charged. Your items are still in your bag - please try again with another payment method.",
    toCart: "Back to your bag",
    refundSubject: "{shop}: we've refunded {amount} for order {ref}",
    refundBody: "We've refunded <b>{amount}</b> for order <b>{ref}</b>. The money will be back in your account within 5-10 business days, depending on your bank.",
    refundAll: "The order has been cancelled and refunded in full."
  },
  // v73: lenkų kalba (vaidore.pl) - Stripe lango tekstai, klaidos ir laiškai pirkėjui
  pl: {
    sample: "próbka 2 ml",
    pcs: "1 szt.",
    gift: "Pakowanie na prezent",
    free: "{name} - gratis",
    locker: "Automat paczkowy",
    changeShip: "Zmień sposób dostawy",
    trustNote: "Bezpieczna płatność • Wysyłka w ciągu {days} dni roboczych",
    "omniva.locker": "Automat paczkowy Omniva",
    "lpexpress.locker": "Automat paczkowy LP Express",
    "dpd.locker": "Automat paczkowy DPD Pickup",
    "omniva.courier": "Kurier Omniva pod drzwi",
    "lpexpress.courier": "Kurier LP Express pod drzwi",
    "dpd.courier": "Kurier DPD pod drzwi",
    no_country: "Wybierz kraj dostawy",
    bad_method: "Wybierz sposób dostawy",
    method_perfume: "Tym sposobem nie możemy wysłać perfum (zawierają alkohol) - wybierz inny",
    locker_needed: "Wybierz automat paczkowy",
    bad_qty: "Nieprawidłowa ilość",
    disc_invalid: "Zestaw odkrywcy musi zawierać różne zapachy - odśwież stronę",
    disc_out: "{name} jest chwilowo wyprzedany - zmień zestaw",
    stale_item: "W koszyku jest produkt, który nie jest już dostępny - odśwież stronę",
    out_of_stock: "{name} jest chwilowo wyprzedany - usuń go z koszyka",
    low_stock: "{name}: zostało tylko {n} szt.",
    empty_cart: "Koszyk jest pusty",
    payments_off: "Płatności nie są jeszcze włączone",
    stripe_error: "Błąd płatności",
    stripe_unreachable: "Usługa płatności jest niedostępna",
    code_invalid: "Taki kod rabatowy nie istnieje lub wygasł",
    review_product: "Nie znaleziono produktu - odśwież stronę",
    review_rating: "Wybierz ocenę gwiazdkami",
    review_name: "Podaj swoje imię",
    review_short: "Napisz kilka słów (co najmniej 10 znaków)",
    review_email: "Sprawdź adres e-mail",
    review_links: "Opinia nie może zawierać linków",
    review_wait: "Za szybko - poczekaj chwilę i spróbuj ponownie",
    review_limit: "Za dużo opinii w krótkim czasie - spróbuj później",
    review_photos_max: "Maksymalnie 5 zdjęć",
    review_photo_bad: "Nie udało się przyjąć zdjęcia - użyj JPG, PNG lub WebP do 1,5 MB",
    gift_invalid: "Prezent w koszyku jest już nieaktualny - odśwież koszyk",
    giftItem: "Prezent",
    wasPrice: "Wcześniej {sum}",
    hello: "Dzień dobry",
    creditSubject: "{shop}: zwrot ceny próbek - kod {code}",
    creditBody: "<p>Dziękujemy za wybór {shop}!</p><p>Zwracamy cenę próbek: wpisz kod <b style=\"font-size:18px\">{code}</b> przy zakupie flakonu - {amount} rabatu, ważny do {until}.</p>",
    toShop: "Przejdź do sklepu",
    shipSubject: "{shop}: zamówienie {ref} zostało wysłane",
    shipBody: "Twoje zamówienie <b>{ref}</b> zostało wysłane",
    tracking: "Numer przesyłki",
    myOrders: "Moje zamówienia",
    restockSubject: "{name} - znów dostępny",
    restockBody: "Zapach <b>{name}</b>, na który czekałeś, jest znów dostępny.",
    view: "Zobacz",
    welcomeSubject: "Witamy w {shop}!",
    welcomeBody: "Dziękujemy za zapisanie się do newslettera. Jako pierwszy dowiesz się o nowych zapachach i ofertach - piszemy rzadko.",
    browse: "Zobacz zapachy",
    visit: "Odwiedź {shop}",
    newsFoot: "Otrzymujesz tę wiadomość, ponieważ zapisałeś się do newslettera {shop}.",
    unsubscribe: "Wypisz się",
    termsAccept: "Akceptuję [regulamin sklepu]({url}) i [politykę prywatności]({privacy})",
    termsNote: "Płacąc, akceptujesz [regulamin sklepu]({url}) i [politykę prywatności]({privacy}). Masz {days} dni na odstąpienie od umowy.",
    confirmSubject: "{shop}: otrzymaliśmy zamówienie {ref}",
    confirmHead: "Dziękujemy za zamówienie!",
    confirmBody: "Otrzymaliśmy Twoją płatność. Zamówienie <b>{ref}</b> spakujemy i wyślemy w ciągu {days} dni roboczych, a gdy paczka będzie w drodze, prześlemy Ci numer przesyłki.",
    item: "Produkt",
    qty: "Ilość",
    sum: "Kwota",
    shippingLbl: "Dostawa",
    totalLbl: "Razem",
    vatLbl: "w tym VAT",
    vatIncl: "Ceny zawierają VAT.",
    deliverTo: "Miejsce dostawy",
    giftLbl: "Pakowanie na prezent",
    giftNote: "Liścik",
    creditHead: "Zwracamy cenę próbek",
    creditLine: "Wpisz kod <b style=\"font-size:17px\">{code}</b> przy zakupie flakonu - {amount} rabatu, ważny do {until}.",
    receiptNote: "Potwierdzenie płatności wyśle osobno nasz partner płatniczy Stripe.",
    questions: "Masz pytania? Po prostu odpowiedz na tę wiadomość.",
    terms: "Regulamin",
    payFailedSubject: "{shop}: płatność nie powiodła się",
    payFailedBody: "Niestety płatność nie powiodła się, więc zamówienie nie zostało złożone, a pieniądze nie zostały pobrane. Produkty czekają w koszyku - spróbuj ponownie inną metodą płatności.",
    toCart: "Wróć do koszyka",
    refundSubject: "{shop}: zwróciliśmy {amount} za zamówienie {ref}",
    refundBody: "Zwróciliśmy <b>{amount}</b> za zamówienie <b>{ref}</b>. Pieniądze wrócą na Twoje konto w ciągu 5-10 dni roboczych (zależnie od banku).",
    refundAll: "Zamówienie zostało anulowane, zwróciliśmy całą kwotę."
  }
};
export const tx = (lang, key, vars) => String(TXT[langOf(lang)][key] ?? TXT.lt[key] ?? key).replace(/\{(\w+)\}/g, (m, k) => (vars?.[k] ?? m));
// Klaida pirkėjui: kodas (programėlei) + tekstas jo kalba
const fail = (status, lang, code, vars) => json(status, { error: tx(lang, code, vars), code });
// Bazės įrašo tekstas kalba (products.i18n.en.name …), nėra - lietuviškas
const loc = (lang, o, k) => (lang !== "lt" && String(o?.i18n?.[lang]?.[k] || "").trim()) || o?.[k] || "";
const setLoc = (lang, S, path, fallback) => (lang !== "lt" && String(path.reduce((x, k) => x?.[k], S?.i18n?.[lang]) || "").trim()) || fallback;
// v33g: pristatymo zonos (settings.zones); senas nustatymas - viena zona iš shipping + countries
export function shipZones(S) {
  if (Array.isArray(S?.zones) && S.zones.length)
    return S.zones.map(z => ({ ...z, countries: (z.countries || []).map(c => String(c).toUpperCase()), methods: z.methods || [] }));
  return [
    {
      id: "default",
      countries: S?.countries || ["LT"],
      freeFrom: S?.freeShippingFrom,
      methods: (S?.shipping || []).map(o => ({ ...o, name: undefined, carrier: o.id === "omniva" ? "omniva" : "dpd", kind: o.id === "omniva" ? "locker" : "courier" }))
    }
  ];
}
// v39: apmokėjimo nustatymai (settings.payments, administravime Nustatymai → Apmokėjimas)
//   autoTax - Stripe Tax (PVM pagal pirkėjo šalį; kainos su PVM), invoice - PDF sąskaita faktūra po apmokėjimo,
//   taxId - įmonės PVM kodo laukas, terms - privalomas sutikimo langelis (Stripe → Settings → Public details → Terms of service)
export const payOpts = S => {
  const p = S?.payments || {};
  // v41: inShop - apmokėjimas pačioje parduotuvėje (Stripe Elements), jei įrašytas viešas (publishable) raktas
  const pk = /^pk_(live|test)_[A-Za-z0-9]+$/.test(String(p.publishableKey || "").trim()) ? String(p.publishableKey).trim() : "";
  // v41e: express - Apple Pay / Google Pay mygtukai prekės puslapyje ir krepšeliuose (nepriklauso nuo apmokėjimo lango)
  return { autoTax: p.autoTax === true, invoice: p.invoice === true, taxId: p.taxId !== false, terms: p.terms === true, inShop: p.inShop !== false && !!pk, express: p.express !== false && !!pk, pk };
};
// v41: Stripe Elements su Checkout Sessions - nauja API versija tik šiems kvietimams (Stripe.js - js.stripe.com/endive)
export const ELEMENTS_API = "2026-09-30.endive";
// Įmonės rekvizitai vienoje eilutėje (laiškų ir sąskaitų poraštei); šablonai „[…]“ - praleidžiami
const filled = v => (v && !/^\[.*\]$/.test(String(v).trim()) ? String(v).trim() : "");
// v73: rekvizitų žymės pirkėjo kalba (laiškų poraštė)
const CO_LBL = { lt: ["į. k.", "PVM k."], en: ["Company no.", "VAT no."], pl: ["Nr rej.", "Nr VAT"] };
export const companyLine = (S, lang = "lt") => {
  const c = S?.company || {};
  const [code, vat] = CO_LBL[lang] || CO_LBL.lt;
  return [filled(c.name), filled(c.code) && `${code} ${filled(c.code)}`, filled(c.vat) && `${vat} ${filled(c.vat)}`, filled(c.address)].filter(Boolean).join(" · ");
};
// Talpos pavadinimas (v15): sizes[].unit - "g" (žvakės), "vnt" (elektrinis difuzorius), kitaip ml
const sizeName = (p, ml, lang = "lt") => {
  if (ml === SAMPLE_ML && !TYPE_ONE[p.type]) return tx(lang, "sample");
  const unit = (p.sizes || []).find(s => Number(s.ml) === ml)?.unit || "ml";
  return unit === "vnt" ? tx(lang, "pcs") : `${ml} ${unit}`;
};
const cents = v => Math.round(Number(v) * 100);
const inStock = p => p.stock == null || p.stock > 0;
// v71: rinkos valiuta (EUR, GBP…) - „12,49 £“ / „£12.49“
const CUR_SIGN = { EUR: "€", GBP: "£", USD: "$", PLN: "zł" };
export const eurTxt = (c, lang = "lt", cur = "EUR") => {
  const k = String(cur || "EUR").toUpperCase();
  const sign = CUR_SIGN[k] || k;
  return lang === "en" ? `${sign}${(c / 100).toFixed(2)}` : `${(c / 100).toFixed(2).replace(".", ",")} ${sign}`;
};
export const orderRef = id => String(id || "").slice(-8).toUpperCase();
// v30: ilgi brūkšniai (U+2012-2015) ir minuso ženklas (U+2212) - visur paprastas „-“ (ir bazės tekstuose)
export const plain = v => String(v ?? "").replace(/[\u2012-\u2015\u2212]/g, "-");
export const escHtml = v => plain(v).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
const clean = (v, n) =>
  String(v ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, n);

function keyFrom(env, jsonName, legacy) {
  try {
    const k = JSON.parse(env[jsonName] || "{}").default;
    if (k) return k;
  } catch {
    /* senesni raktai */
  }
  return env[legacy] || "";
}

export function createShop(env) {
  const SB_URL = env.SUPABASE_URL;
  const SECRET = keyFrom(env, "SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
  const PUBLIC = keyFrom(env, "SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
  const svcHeaders = extra => ({ apikey: SECRET, ...(SECRET.startsWith("eyJ") ? { Authorization: `Bearer ${SECRET}` } : {}), ...extra });

  // ── Duomenų bazė (serverio teisės - RLS netaikoma) ───
  async function db(path, { method = "GET", body, prefer } = {}) {
    const r = await fetch(`${SB_URL}/rest/v1/${path}`, {
      method,
      headers: svcHeaders({ ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(prefer ? { Prefer: prefer } : {}) }),
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const d = r.status === 204 ? null : await r.json().catch(() => null);
    if (!r.ok) throw Object.assign(new Error(d?.message || `DB ${r.status}`), { status: r.status });
    return d;
  }
  // v67: apmokėjimui - tik reikalingi stulpeliai (be aprašymų, nuotraukų ir natų - mažiau duomenų, greičiau)
  // v71: mk (loadMarket) - rinkos nustatymai (pristatymas, valiuta, apmokėjimas, rekvizitai), kainos ir paslėptos prekės
  async function loadShop(cols = "*", mk = null) {
    const [products, settings] = await Promise.all([db(`products?select=${cols}`), db("settings?select=data&id=eq.1")]);
    let S = settings?.[0]?.data || {};
    let list = products.filter(p => p.visible !== false);
    if (mk?.m) {
      S = mkSettings(S, mk.m);
      list = list
        .filter(p => !mk.ov.get(String(p.id))?.hidden)
        .map(p => {
          const o = mk.ov.get(String(p.id));
          return { ...p, ...(p.sizes ? { sizes: mkSizes(p.sizes, mk.m, o) } : {}), ...(p.sample != null ? { sample: mkSample(p.sample, mk.m, o) } : {}) };
        });
    }
    return { S, BY_ID: new Map(list.map(p => [p.id, p])) };
  }
  // v71: rinkos (lentelė markets; be migracijos - nėra, tada viskas kaip anksčiau: EUR, bendri nustatymai). Talpykla 30 s.
  let MK_ALL = null;
  async function loadMarkets() {
    if (MK_ALL && Date.now() - MK_ALL.t < 30000) return MK_ALL.v;
    const rows = await db("markets?select=*&order=sort").catch(() => null);
    const v = Array.isArray(rows) ? rows.map(mkNorm).filter(Boolean) : [];
    MK_ALL = { t: Date.now(), v };
    return v;
  }
  async function loadMarket(code) {
    const c = String(code || "").toLowerCase();
    if (!/^[a-z]{2,8}$/.test(c)) return null;
    const list = await loadMarkets();
    const m = list.find(x => x.code === c);
    if (!m) return null;
    const prods = await db(`market_products?market=eq.${c}&select=product_id,hidden,prices`).catch(() => []);
    return { m, list, ov: new Map((prods || []).map(r => [String(r.product_id), r])) };
  }
  // Nuorodos laiškuose: rinkos domenas (aktyvios) ir jos numatytoji kalba; kitaip - SITE_URL ir jo rinka
  async function linksFor(code) {
    const list = await loadMarkets();
    const m = list.find(x => x.code === String(code || "").toLowerCase());
    if (m && m.active && m.domain) return { site: `https://${m.domain}`, def: m.locale };
    const host = new URL(siteUrl()).host.replace(/^www\./, "");
    const main = list.find(x => x.domain === host);
    return { site: siteUrl(), def: main ? main.locale : "lt" };
  }
  // v73: lenkiškos nuorodos - visada lenkų rinkos domenas (kitų rinkų svetainėse /pl/… nėra), net jei rinkų sąrašas nepasiekiamas
  const linkTo = (L, lang, lt) => (lang === "pl" && L?.def !== "pl" ? linkOf("pl", pubPath("pl", lt, "pl")) : `${L?.site || siteUrl()}/${pubPath(lang, lt, L?.def || "lt")}`.replace(/\/$/, ""));
  // v40: nuolaidos (lentelė promotions; be migracijos - nėra) ir prekių kolekcijos (nuolaidoms pagal kolekciją)
  async function loadPromos() {
    const [rows, links] = await Promise.all([db("promotions?select=*&on=eq.true").catch(() => []), db("product_categories?select=product_id,category_id").catch(() => [])]);
    const cats = new Map();
    for (const l of links || []) cats.set(l.product_id, [...(cats.get(l.product_id) || []), l.category_id]);
    return { promos: (rows || []).map(normPromo).filter(Boolean), cats };
  }
  // Prisijungęs vartotojas iš Authorization (jo paties JWT); svečias - null
  async function userFrom(req) {
    const h = req.headers.get("authorization") || "";
    const token = h.replace(/^Bearer\s+/i, "");
    if (!token || !token.startsWith("eyJ") || token === PUBLIC) return null;
    const r = await fetch(`${SB_URL}/auth/v1/user`, { headers: { apikey: PUBLIC || SECRET, Authorization: `Bearer ${token}` } });
    if (!r.ok) return null;
    const u = await r.json();
    return u?.id ? { ...u, token } : null;
  }
  async function isAdmin(user) {
    if (!user) return false;
    const r = await fetch(`${SB_URL}/rest/v1/rpc/is_admin`, {
      method: "POST",
      headers: { apikey: PUBLIC || SECRET, Authorization: `Bearer ${user.token}`, "Content-Type": "application/json" },
      body: "{}"
    });
    return r.ok && (await r.json()) === true;
  }

  // ── Stripe ────────────────────────────────────────────
  function form(obj, prefix = "", out = new URLSearchParams()) {
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined || v === null) continue;
      const key = prefix ? `${prefix}[${k}]` : k;
      if (typeof v === "object") form(v, key, out);
      else out.append(key, String(v));
    }
    return out;
  }
  async function stripe(path, { method = "GET", params = null, idem = null, version = "2024-06-20" } = {}) {
    if (!env.STRIPE_SECRET_KEY) throw Object.assign(new Error("Nėra STRIPE_SECRET_KEY"), { status: 503 });
    const headers = { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, "Stripe-Version": version };
    let body;
    if (params) {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
      body = form(params).toString().replace(/%7BCHECKOUT_SESSION_ID%7D/g, "{CHECKOUT_SESSION_ID}");
    }
    if (idem) headers["Idempotency-Key"] = idem;
    const r = await fetch(`https://api.stripe.com/v1/${path}`, { method, headers, body });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data?.error?.message || `Stripe ${r.status}`), { status: r.status, stripe: data?.error });
    return data;
  }
  const siteUrl = () => (env.SITE_URL || "https://vaidore.com").replace(/\/$/, "");
  // v73: lenkiškos nuorodos laiškuose - lenkų rinkos domenas (vaidore.pl, lenkų kalba be priešdėlio); kitos - SITE_URL
  const linkOf = (lang, rel) =>
    lang === "pl" ? `${(env.SITE_URL_PL || "https://vaidore.pl").replace(/\/$/, "")}/${String(rel).replace(/^pl(?:\/|$)/, "")}`.replace(/\/$/, "") : `${siteUrl()}/${rel}`;
  // Grįžimo adresas po apmokėjimo - ta pati svetainė, iš kurios pirkta (vaidore.com, GitHub Pages kopija, Vercel peržiūra),
  // bet tik iš leidžiamų adresų (SITE_URLS, kableliais), kad nebūtų galima nukreipti į svetimą svetainę
  // v71: ir visų rinkų domenai (vaidore.lt, vaidore.co.uk; su www)
  function pickSite(candidate, markets = []) {
    const allowed = [
      ...(env.SITE_URLS || `${siteUrl()},https://www.vaidore.com,https://vakomb.github.io/vaidore`).split(","),
      ...markets.flatMap(m => [m.domain, ...(m.aliases || [])].filter(Boolean).flatMap(d => [`https://${d}`, `https://www.${d}`]))
    ].map(x => x.trim().replace(/\/$/, ""));
    const c = String(candidate || "").replace(/\/$/, "");
    if (allowed.includes(c) || /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(c) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(c)) return c;
    return siteUrl();
  }

  // ── Apmokėjimas: krepšelis → Stripe Checkout ──────────
  // v67: prisijungusio pirkėjo Stripe klientas - ruošiamas lygiagrečiai su katalogu ir nuolaidomis (ne po jų).
  // Išsaugotas adresas - atnaujinamas Stripe (užpildomas apmokėjimo puslapyje); be adreso įsimintas klientas
  // naudojamas iškart, be papildomo Stripe užklausimo (pasenęs - pakeičiamas, žr. checkout).
  async function newCustomer(cu, stale) {
    const c = await stripe("customers", {
      method: "POST",
      idem: `vd-cus-${cu.user.id}${stale ? `-${stale}` : ""}`,
      params: { email: cu.user.email, name: cu.prof?.name || undefined, phone: cu.prof?.phone || undefined, shipping: cu.shipping, metadata: { user_id: cu.user.id } }
    });
    await db(`profiles?id=eq.${cu.user.id}`, { method: "PATCH", body: { stripe_customer: c.id } });
    cu.cus = c.id;
    cu.checked = true;
    return c.id;
  }
  async function checkoutCustomer(req) {
    const user = await userFrom(req).catch(() => null);
    if (!user) return null;
    const cu = { user, prof: null, shipping: undefined, cus: null, checked: false };
    try {
      const [prof] = (await db(`profiles?id=eq.${user.id}&select=*`)) || [];
      cu.prof = prof || null;
      const a = prof?.address;
      cu.shipping =
        a?.line1 && a?.city
          ? { name: a.name || prof.name || user.email, phone: prof.phone || undefined, address: { line1: a.line1, line2: a.line2 || undefined, city: a.city, postal_code: a.postal || undefined, country: a.country || "LT" } }
          : undefined;
      // v39b: įsimintas pirkėjas gali būti iš kitos Stripe paskyros / režimo (test → live) - tada kuriamas naujas
      let cus = prof?.stripe_customer || null;
      const stale = cus;
      if (cus && cu.shipping) {
        try {
          const c = await stripe(`customers/${cus}`, { method: "POST", params: { shipping: cu.shipping } });
          if (c?.deleted) cus = null;
          else cu.checked = true;
        } catch (err) {
          if (err.status === 404 || err.stripe?.code === "resource_missing") cus = null;
          else throw err;
        }
      }
      cu.cus = cus;
      if (!cus) await newCustomer(cu, stale);
    } catch (err) {
      console.error("customer", err.message);
      cu.cus = null;
    }
    return cu;
  }
  const badCustomer = err => err.stripe?.param === "customer" || err.stripe?.code === "resource_missing" || /no such customer/i.test(err.message || "");

  async function checkout(req) {
    const body = await req.json().catch(() => null);
    const lang = langOf(body?.lang);
    if (!env.STRIPE_SECRET_KEY) return fail(503, lang, "payments_off");
    // v67: greičiau - katalogas, nuolaidos ir pirkėjas kraunami VIENU METU (anksčiau - vienas po kito)
    const promosP = loadPromos();
    const custP = checkoutCustomer(req);
    // v71: rinka (domenas, iš kurio perkama) - kainos, valiuta, pristatymas, nuolaidos ir grįžimo adresas pagal ją
    const mk = await loadMarket(body?.market).catch(() => null);
    const market = mk?.m.code || "";
    const { S, BY_ID } = await loadShop("id,name,i18n,sizes,sample,stock,type,scent_id,visible", mk);
    const DISC = S.discovery || null;
    const currency = S.currency || "eur";
    const CUR = currency.toUpperCase();
    // v41c: Apple Pay / Google Pay mygtukai prekės puslapyje („product“ - perkama tik ta prekė) ir krepšeliuose („cart“) -
    // ta pati sesija parduotuvėje (ui_mode elements); išjungus apmokėjimą parduotuvėje - mygtukų nėra (Stripe puslapis nekuriamas)
    const express = body?.express === "product" || body?.express === "cart" ? body.express : "";
    if (express && !payOpts(S).express) return json(200, { ui: "none" });
    // v43: Stripe eilutėse - BE nuotraukų (images): pagrindiniame Stripe ekrane jokių prekių nuotraukų,
    // prekės matomos tik „Peržiūrėti duomenis“ sąraše (pavadinimas · talpa, kiekis, kaina)
    const maxQty = S.maxQty || 10;
    const items = Array.isArray(body?.items) ? body.items.slice(0, 30) : [];
    const lines = [];
    const meta = []; // v40: nuolaidų varikliui - eilutė lines[k] ↔ meta[k]
    let subtotal = 0;
    let hasPerfume = false; // v33g: kvepaluose yra alkoholio - būdai su perfume: false negalimi
    let sampleCredit = 0;
    for (const it of items) {
      const qty = Math.round(Number(it?.qty));
      if (!(qty >= 1 && qty <= maxQty)) return fail(400, lang, "bad_qty");
      if (DISC && it?.id === DISC.id) {
        const picks = Array.isArray(it.picks) ? it.picks.map(String) : [];
        if (!(picks.length === DISC.count && new Set(picks).size === picks.length && picks.every(id => BY_ID.has(id) && Number(BY_ID.get(id).sample) > 0)))
          return fail(400, lang, "disc_invalid");
        const out = picks.map(id => BY_ID.get(id)).find(p => !inStock(p));
        if (out) return fail(409, lang, "disc_out", { name: loc(lang, out, "name") });
        subtotal += DISC.price * qty;
        meta.push({ key: String(lines.length), id: DISC.id, qty, price: cents(DISC.price), type: "kvepalai", scent: "" });
        hasPerfume = true;
        sampleCredit += cents(DISC.price) * qty;
        lines.push({
          quantity: qty,
          price_data: {
            currency,
            unit_amount: cents(DISC.price),
            product_data: {
              name: plain(`${setLoc(lang, S, ["discovery", "name"], DISC.name)} · ${DISC.count} × 2 ml`),
              description: plain(picks.map(id => loc(lang, BY_ID.get(id), "name")).join(", ")),
              metadata: { product_id: DISC.id, picks: picks.join(",") }
            }
          }
        });
        continue;
      }
      const p = BY_ID.get(String(it?.id || ""));
      const ml = Number(it?.ml);
      const price = p && (ml === SAMPLE_ML ? Number(p.sample) : Number((p.sizes || []).find(s => Number(s.ml) === ml)?.price));
      if (!p || !price) return fail(400, lang, "stale_item");
      if (!inStock(p)) return fail(409, lang, "out_of_stock", { name: loc(lang, p, "name") });
      if (p.stock != null && ml !== SAMPLE_ML && qty > p.stock) return fail(409, lang, "low_stock", { name: loc(lang, p, "name"), n: p.stock });
      const gift = it?.gift ? String(it.gift).slice(0, 60) : "";
      if (!gift) subtotal += price * qty; // dovana - ne pirkinio suma (nemokamo pristatymo ribai)
      meta.push({ key: String(lines.length), id: p.id, qty, price: cents(price), type: p.type || "kvepalai", scent: p.scent_id || "", gift });
      if (ALCOHOL(p)) hasPerfume = true;
      if (ml === SAMPLE_ML) sampleCredit += cents(price) * qty;
      lines.push({
        quantity: qty,
        price_data: {
          currency,
          unit_amount: cents(price),
          product_data: {
            name: plain(`${loc(lang, p, "name")} · ${sizeName(p, ml, lang)}`),
            // v39d / v43: apmokant - tik pavadinimas, kiekis ir kaina (be nuotraukos, tipo, šūkio ir natų)
            metadata: { product_id: p.id, ml: String(ml) }
          }
        }
      });
    }
    if (!lines.length) return fail(400, lang, "empty_cart");

    // v40: nuolaidos - perskaičiuojamos čia (promo.js), naršyklės sumomis nepasitikima
    const code = promoCode(body?.code);
    let promoInfo = { applied: [], freeShip: false, discount: 0 };
    {
      const { promos, cats } = await promosP;
      for (const m of meta) m.cats = cats.get(m.id) || [];
      if (code && !promos.some(p => p.code === code && promoLive(p, { codes: [code], market }))) return fail(400, lang, "code_invalid");
      const pc = priceCart(meta, promos, { codes: code ? [code] : [], market });
      if (pc.badGifts.length) return fail(409, lang, "gift_invalid");
      const label = id => {
        const p = promos.find(x => x.id === id);
        return p ? plain(loc(lang, p, "label") || p.name) : "";
      };
      const out = [];
      pc.lines.forEach((r, k) => {
        const L = lines[k];
        if (!r.disc) return out.push(L);
        const byAmt = new Map();
        for (const u of r.units) byAmt.set(u, (byAmt.get(u) || 0) + 1);
        for (const [amt, q] of byAmt) {
          const pd = L.price_data.product_data;
          const gift = meta[k].gift && amt === 0;
          // v39d: be nuolaidos pavadinimo ir procentų - tik kaina be nuolaidos („Buvo 4,99 €“) arba „Dovana“
          const note = amt === r.price ? "" : gift ? tx(lang, "giftItem") : tx(lang, "wasPrice", { sum: eurTxt(r.price, lang, CUR) });
          out.push({
            ...L,
            quantity: q,
            price_data: { ...L.price_data, unit_amount: amt, product_data: { ...pd, description: plain(note ? `${note}${pd.description ? ` · ${pd.description}` : ""}` : pd.description || "").slice(0, 250) || undefined } }
          });
        }
      });
      lines.splice(0, lines.length, ...out);
      promoInfo = pc;
    }

    const metadata = { shop: S.shop || "Vaidore", lang };
    if (market) {
      metadata.market = market;
      metadata.currency = CUR;
    }
    if (body?.gift?.on && S.gift && S.gift.on !== false) {
      lines.push({ quantity: 1, price_data: { currency, unit_amount: cents(S.gift.price), product_data: { name: tx(lang, "gift") } } });
      metadata.gift = "taip";
      const note = clean(body.gift.note, Math.min(S.gift.noteMax || 200, 490));
      if (note) metadata.gift_note = note;
    }
    if (sampleCredit && S.sampleCredit) metadata.sample_credit_cents = String(sampleCredit);
    if (promoInfo.applied.length) {
      metadata.promos = promoInfo.applied.map(a => a.id).join(",").slice(0, 490);
      metadata.discount_cents = String(promoInfo.discount);
    }
    if (code) metadata.code = code;

    // v33g: pristatymas pagal šalis (settings.zones; be jų - senas shipping + countries kaip viena zona)
    const zones = shipZones(S);
    // šalis nenurodyta (senesnė programėlės versija pirkėjo telefone) - Lietuva
    const cc = String(body?.shipping?.country || (zones.some(z => z.countries.includes("LT")) ? "LT" : zones[0]?.countries[0] || "")).toUpperCase();
    const zone = zones.find(z => z.countries.includes(cc));
    if (!zone) return fail(400, lang, "no_country");
    const allowed = zone.methods.filter(m => m.on !== false && (m.perfume !== false || !hasPerfume));
    const asked = zone.methods.find(m => m.id === body?.shipping?.method && m.on !== false) || null;
    if (asked && asked.perfume === false && hasPerfume) return fail(400, lang, "method_perfume");
    if (!allowed.length) return fail(400, lang, "bad_method");
    let method = asked && allowed.includes(asked) ? asked : null;
    const free = subtotal >= Number(zone.freeFrom ?? S.freeShippingFrom) || promoInfo.freeShip;
    const lk = body?.shipping?.locker;
    const locker =
      method?.kind === "locker" && lk
        ? method.carrier === "omniva"
          ? /^\d{4,6}$/.test(String(lk.zip)) && { zip: String(lk.zip), name: clean(lk.name, 120), addr: clean(lk.addr, 120), city: clean(lk.city, 60) }
          : clean(lk.name, 120).length >= 3 && {
              // v42h: DPD (id LT9xxxx) / v42i: LP Express (id 0040) - iš sąrašo (adresas, miestas) arba įrašytas ranka
              zip: /^[A-Z]{0,2}\d{4,6}$/.test(String(lk.zip || "")) ? String(lk.zip) : "",
              name: clean(lk.name, 120),
              addr: clean(lk.addr, 120),
              city: clean(lk.city, 60)
            }
        : null;
    // v41c: greitasis mokėjimas be pasirinkto paštomato - kurjerio būdai (adresas - iš Apple Pay / Google Pay)
    if (express && method?.kind === "locker" && !locker) method = null;
    if (method?.kind === "locker" && method.carrier !== "omniva" && !locker) return fail(400, lang, "locker_needed");
    const mName = o => o.name?.trim() || tx(lang, `${o.carrier}.${o.kind}`);
    const dayRange = o => {
      const m = String(o.days || "").match(/(\d+)(?:\s*-\s*(\d+))?/);
      return m ? [Number(m[1]), Number(m[2] || m[1])] : [1, 3];
    };
    // v42b: siuntimo būdas - „Omniva paštomatas · Kauno Akropolio paštomatas“ (be „nemokamai“; kaina ir laikas - atskirai).
    // Stripe puslapyje siuntimo skiltyje kitų elementų nėra; papildomi laukai (custom_fields) Apple Pay / Google Pay
    // paslepia į karuselę - todėl jų nenaudojame. Pilnas adresas - parduotuvės lange ir Apple Pay / Google Pay (withLocker)
    const lockerText = locker ? [locker.name, locker.addr, locker.city].map(v => plain(v || "").trim()).filter(Boolean).join(", ") : "";
    const fit = s => (s.length <= 100 ? s : `${s.slice(0, 99).replace(/[\s,·]+\S*$/, "")}…`);
    const rateName = (o, withLocker) => {
      const base = plain(mName(o));
      if (!locker || o !== method) return base.slice(0, 100);
      // v42i: LP Express paštomato pavadinimas trumpas („Maxima“) - pridedamas adresas
      // v73b: DPD Lenkijoje - gatvė, miestas ir automato numeris („Piotrkowska, Łódź, PL88094“)
      const short = [locker.name, ...(method.carrier === "lpexpress" ? [locker.addr, locker.city] : method.carrier === "dpd" && /^PL\d/.test(locker.zip) ? [locker.city, locker.zip] : [])].map(v => plain(v || "").trim()).filter(Boolean).join(", ");
      return fit(`${base} · ${withLocker ? lockerText : short || lockerText}`);
    };
    const rate = (o, withLocker = false) => ({
      shipping_rate_data: {
        type: "fixed_amount",
        display_name: rateName(o, withLocker),
        fixed_amount: { amount: free ? 0 : cents(o.price), currency },
        delivery_estimate: { minimum: { unit: "business_day", value: dayRange(o)[0] }, maximum: { unit: "business_day", value: dayRange(o)[1] } },
        metadata: { method: o.id }
      }
    });
    const site = pickSite(body?.site, mk?.list || []);
    if (market) metadata.domain = site.replace(/^https?:\/\//, "").slice(0, 100);
    // v71: adresai - rinkos numatytoji kalba be priešdėlio (vaidore.com/thank-you, vaidore.com/lt/aciu)
    const pathFor = (l, lt) => pubPath(l, lt, mk?.m.locale || "lt");
    const P = payOpts(S);
    // v39: kainos su PVM (tax_behavior: inclusive) - Stripe Tax įjungus suma nesikeičia, PVM išskiriamas kvite
    // v71: rinka be PVM kainose (prices_incl_vat: false) - PVM pridedamas (exclusive)
    if (P.autoTax) lines.forEach(l => (l.price_data.tax_behavior = S.vat?.incl === false ? "exclusive" : "inclusive"));
    const params = {
      mode: "payment",
      submit_type: "pay",
      locale: { en: "en-GB", pl: "pl" }[lang] || "lt",
      line_items: lines,
      shipping_options: (method ? [method] : allowed.filter(m => m.kind !== "locker")).map(o => rate(o)),
      phone_number_collection: { enabled: true }, // v43b: paštomatui su telefonu iš krepšelio - išjungiama (žr. žemiau)
      // Stripe Tax ir paštomatas (be pristatymo adreso) - PVM šaliai nustatyti reikia mokėtojo adreso
      billing_address_collection: P.autoTax && locker ? "required" : "auto",
      // v39c: nuolaidų kodai - tik krepšelyje (promo.js); Stripe laukas „Pridėti kodą“ nerodomas
      allow_promotion_codes: false,
      // v39: apmokėjimo langas galioja 35 min. - likučiai tikrinami kuriant sesiją, todėl senas langas neperparduoda
      expires_at: Math.floor(Date.now() / 1000) + 35 * 60,
      success_url: `${site}/${pathFor(lang, "aciu")}?s={CHECKOUT_SESSION_ID}`,
      cancel_url: `${site}/${pathFor(lang, "krepselis")}`,
      payment_intent_data: { description: `${S.shop || "Vaidore"} - ${{ en: "online order", pl: "zamówienie internetowe" }[lang] || "užsakymas internetu"}`, metadata: { shop: S.shop || "Vaidore", lang, ...(market ? { market } : {}) } },
      metadata
    };
    if (P.autoTax) params.automatic_tax = { enabled: true };
    if (P.taxId) params.tax_id_collection = { enabled: true };
    if (P.invoice) params.invoice_creation = { enabled: true, invoice_data: { metadata: { shop: S.shop || "Vaidore" }, ...(companyLine(S, lang) ? { footer: companyLine(S, lang).slice(0, 5000) } : {}) } };
    // Sutikimas su pirkimo sąlygomis: Stripe žymimasis langelis (reikia „Terms of service“ adreso Stripe nustatymuose)
    // arba - tekstas su nuoroda po mygtuku
    const terms = `${site}/${pathFor(lang, "salygos")}`;
    if (P.terms) params.consent_collection = { terms_of_service: "required" };
    params.custom_text = { [P.terms ? "terms_of_service_acceptance" : "after_submit"]: { message: tx(lang, P.terms ? "termsAccept" : "termsNote", { url: terms, privacy: `${site}/${pathFor(lang, "privatumas")}`, days: Number(S.returnDays) || 14 }) } };
    // v42f: po „Mokėti“ centre - „Keisti pristatymo būdą“ (→ krepšelis), po juo - sąlygų tekstas (markdown eilutės lūžis „  \n“)
    const change = `**[${tx(lang, "changeShip")}](${site}/${pathFor(lang, "krepselis")})**`;
    const after = params.custom_text.after_submit?.message;
    params.custom_text.after_submit = { message: (after ? `${change}  \n${after}` : change).slice(0, 1200) };
    // v43: virš „Mokėti“ - pasitikėjimo žinutė (išsiuntimo laikas - iš nustatymų „dispatch“)
    {
      const days = String(S.dispatch || "").match(/\d+(?:\s*-\s*\d+)?/)?.[0]?.replace(/\s/g, "") || "1-2";
      params.custom_text.submit = { message: tx(lang, "trustNote", { days }) };
    }
    // v43b: paštomatui telefonas įrašytas krepšelyje - Stripe jo nebeklausia (kitaip „Kontaktinė informacija“ dubliuojasi)
    const shipPhone = String(body?.shipping?.phone || "").replace(/[^\d+]/g, "");
    if (locker && /^\+\d{8,15}$/.test(shipPhone)) {
      params.phone_number_collection = { enabled: false };
      metadata.phone = shipPhone;
    }
    if (method) metadata.ship_method = method.id;
    metadata.country = cc;
    if (method) metadata.carrier = `${method.carrier}.${method.kind}`;
    if (locker) {
      metadata.locker = `${tx("lt", `${method.carrier}.locker`)} · ${[locker.zip, locker.name, [locker.addr, locker.city].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}`.slice(0, 490);
    } else {
      params.shipping_address_collection = { allowed_countries: [cc] };
    }
    growth().checkoutExtras({ S, body, params, metadata }); // v71: Meta id (su sutikimu), apleisto apmokėjimo atkūrimas
    // Prisijungęs pirkėjas: užsakymas susiejamas su paskyra, Stripe įrašo jo el. paštą ir adresą
    const cu = await custP;
    const user = cu?.user || null;
    if (user) {
      metadata.user_id = user.id;
      if (cu.cus) {
        params.customer = cu.cus;
        // customer_update.shipping - tik kai Stripe klausia pristatymo adreso (paštomatui - ne, kitaip Stripe atmeta sesiją)
        params.customer_update = { name: "auto", address: "auto", ...(params.shipping_address_collection ? { shipping: "auto" } : {}) };
      } else params.customer_email = user.email;
    }
    // v41: apmokėjimas parduotuvėje (Stripe Elements) - ta pati sesija, tik be Stripe puslapio; nepavyko - Stripe puslapis
    if ((body?.ui === "elements" && P.inShop) || (express && P.express)) {
      // „Pirkti dabar“ prekės puslapyje - krepšelis po apmokėjimo neišvalomas (k=1)
      const ep = { ...params, phone_number_collection: { enabled: true }, ui_mode: "elements", return_url: express === "product" ? `${params.success_url}&k=1` : params.success_url };
      if (locker) ep.shipping_options = [rate(method, true)];
      for (const k of ["success_url", "cancel_url", "custom_text", "submit_type", "locale", "consent_collection", "custom_fields", "after_expiration"]) delete ep[k];
      // Paštomatui pristatymo adreso nėra - gavėjo vardas renkamas atskirai (kurjeriui - iš adreso)
      // (Apple Pay / Google Pay - vardą duoda piniginė)
      if (locker && !express) ep.name_collection = { individual: { enabled: true, optional: false } };
      try {
        const data = await stripe("checkout/sessions", { method: "POST", params: ep, version: ELEMENTS_API });
        return json(200, { id: data.id, ui: "elements", client_secret: data.client_secret, pk: P.pk, terms: P.terms, taxId: P.taxId, locker: !!locker });
      } catch (err) {
        console.error("Stripe elements", err.status, err.message);
        if (express) return fail(502, lang, err.status ? "stripe_error" : "stripe_unreachable");
      }
    }
    try {
      let data;
      try {
        // v42b: be name_collection (nauja API versija Stripe puslapyje dubliavo „Kontaktinė informacija“) - vardą duoda kortelė / piniginė
        data = await stripe("checkout/sessions", { method: "POST", params });
      } catch (err) {
        // v39b: Stripe atmetė pirkėją (pvz. ištrintas ar iš kito režimo) - sukuriamas naujas; nepavyko - apmokama tik su el. paštu
        if (!(params.customer && badCustomer(err))) throw err;
        console.error("customer", err.message);
        const fresh = cu.checked ? null : await newCustomer(cu, params.customer).catch(() => null);
        if (fresh) params.customer = fresh;
        else {
          delete params.customer;
          delete params.customer_update;
          params.customer_email = user.email;
        }
        data = await stripe("checkout/sessions", { method: "POST", params });
      }
      return json(200, { id: data.id, url: data.url });
    } catch (err) {
      console.error("Stripe", err.status, err.message);
      return fail(502, lang, err.status ? "stripe_error" : "stripe_unreachable");
    }
  }

  // ── Mėginukų kainos grąžinimas: vienkartinis Stripe nuolaidos kodas (be atskiros lentelės) ──
  async function ensureCredit(session, S) {
    const c = S.sampleCredit;
    const amount = Number(session?.metadata?.sample_credit_cents) || 0;
    if (!c || !amount || session.payment_status !== "paid") return null;
    const code = `VD-${orderRef(session.id)}`;
    const found = await stripe(`promotion_codes?code=${encodeURIComponent(code)}&limit=1`);
    if (found.data?.[0]) return { code, amount, expires: found.data[0].expires_at };
    const expires = Math.floor(Date.now() / 1000) + c.days * 86400;
    const coupon = await stripe("coupons", {
      method: "POST",
      idem: `vd-coupon-${session.id}`,
      params: { amount_off: amount, currency: S.currency || "eur", duration: "once", name: "Mėginukų kaina grąžinta", max_redemptions: 1, redeem_by: expires }
    });
    await stripe("promotion_codes", {
      method: "POST",
      idem: `vd-promo-${session.id}`,
      params: {
        coupon: coupon.id,
        code,
        max_redemptions: 1,
        expires_at: expires,
        restrictions: { minimum_amount: cents(c.minOrder || 0), minimum_amount_currency: S.currency || "eur" },
        metadata: { session: session.id }
      }
    });
    return { code, amount, expires };
  }
  // Užsakymas → duomenų bazė (vd_record_order: vieną kartą, kartu sumažina likučius). Grąžina { inserted }
  async function recordOrder(s, credit) {
    const items = [];
    const ids = new Set();
    for (const li of s.line_items?.data || []) {
      const md = li.price?.product?.metadata || {};
      if (!md.product_id) continue;
      const it = { id: md.product_id, qty: li.quantity, name: li.description, unit: li.price?.unit_amount || 0, total: li.amount_total };
      if (md.picks) {
        it.picks = md.picks.split(",");
        it.picks.forEach(id => ids.add(id));
      } else {
        it.ml = Number(md.ml);
        ids.add(md.product_id);
      }
      items.push(it);
    }
    const m = s.metadata || {};
    const sd = s.shipping_details;
    const a = sd?.address;
    const order = {
      ref: orderRef(s.id),
      stripe_session: s.id,
      payment_intent: typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id,
      user_id: m.user_id || "",
      email: s.customer_details?.email || "",
      name: s.customer_details?.name || sd?.name || s.customer_details?.individual_name || "",
      phone: s.customer_details?.phone || m.phone || "",
      items,
      product_ids: [...ids],
      amount_total: s.amount_total || 0,
      amount_shipping: s.shipping_cost?.amount_total || 0,
      shipping: {
        method: m.ship_method || "",
        ...(m.country ? { country: m.country } : {}),
        ...(m.carrier ? { carrier: m.carrier } : {}),
        ...(m.locker ? { locker: lockerOf(s, m.locker) } : {}),
        ...(a ? { address: [sd.name, a.line1, a.line2, `${a.postal_code || ""} ${a.city || ""}`.trim(), a.country].filter(Boolean).join(", ") } : {})
      },
      gift: m.gift ? { note: m.gift_note || "" } : null,
      credit_code: credit?.code || null,
      lang: langOf(m.lang),
      // v71: rinka, valiuta, domenas (užsakymų filtras ir statistika administravime)
      market: m.market || "eu",
      currency: String(s.currency || m.currency || "eur").toUpperCase(),
      domain: String(m.domain || "").slice(0, 100),
      amount_tax: s.total_details?.amount_tax || 0,
      tax_id: (s.customer_details?.tax_ids || []).map(t => t.value).filter(Boolean).join(", ").slice(0, 60)
    };
    const inserted = await db("rpc/vd_record_order", { method: "POST", body: { o: order } });
    // v40: nuolaidų panaudojimai - tik naujai įrašytam užsakymui (vieną kartą)
    const used = String(m.promos || "").split(",").filter(Boolean);
    if (inserted === true && used.length) await db("rpc/vd_promo_used", { method: "POST", body: { ids: used } }).catch(err => console.error("promo_used", err.message));
    return { inserted: inserted === true, order };
  }
  // v42: pirkėjas Stripe puslapyje pakeitė paštomato lauką - įrašoma ir jo pastaba
  const lockerOf = (s, base) => {
    const v = plain(String((s.custom_fields || []).find(f => f.key === "locker")?.text?.value || "")).trim();
    const same = x => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
    return v && !same(base).includes(same(v)) ? `${base} · ${v}`.slice(0, 600) : base;
  };
  // v41: parduotuvėje apmokėtos sesijos (paštomatas) gavėjo vardas - individual_name (tik naujoje API versijoje)
  const getSession = async id => {
    const s = await stripe(`checkout/sessions/${id}?expand[]=line_items.data.price.product`);
    if (s && !s.customer_details?.name && !s.shipping_details?.name && s.status === "complete") {
      try {
        const n = await stripe(`checkout/sessions/${id}`, { version: ELEMENTS_API });
        const nm = n?.customer_details?.individual_name || n?.collected_information?.individual_name;
        if (nm) s.customer_details = { ...(s.customer_details || {}), individual_name: nm };
      } catch (err) {
        console.error("session name", err.message);
      }
    }
    return s;
  };

  // ── Padėkos puslapiui: apmokėta? + kodas; įrašo užsakymą, jei webhook dar neatėjo ──
  async function orderInfo(req) {
    const id = new URL(req.url).searchParams.get("s") || "";
    if (!/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(id)) return json(400, { error: "Neteisingas užsakymas" });
    if (!env.STRIPE_SECRET_KEY) return json(503, { error: "Apmokėjimas neįjungtas" });
    try {
      const s = await getSession(id);
      const paid = s.payment_status === "paid";
      let credit = null;
      if (paid) {
        const { S } = await loadShop("id", await loadMarket(s.metadata?.market).catch(() => null));
        credit = await ensureCredit(s, S);
        await recordOrder(s, credit);
      }
      return json(200, { paid, ref: orderRef(s.id), total: (s.amount_total || 0) / 100, credit });
    } catch (err) {
      console.error("order", err.status, err.message);
      return json(err.status === 404 ? 404 : 502, { error: "Užsakymo rasti nepavyko" });
    }
  }

  // ── Laiškai (Resend - nebūtina) ───────────────────────
  // v41: siuntėjas - tik patvirtintas domenas (vaidore.com). Resend nesiunčia „nuo“ gmail.com ir kt. viešų pašto dėžučių -
  // tada siunčiama nuo info@vaidore.com (MAIL_DOMAIN), o atsakymai - į nurodytą dėžutę (reply_to). Atmesta - kitas siuntėjas.
  const FREE_MAIL = /@(gmail|googlemail|yahoo|hotmail|outlook|live|icloud|me|mail|inbox|proton|protonmail)\.[a-z.]+>?\s*$/i;
  const mailFroms = () => {
    const f = String(env.MAIL_FROM || "").trim();
    const name = (f.match(/^\s*"?([^"<]+?)"?\s*</)?.[1] || "Vaidore").trim();
    const own = `${name} <${env.MAIL_SENDER || "info"}@${env.MAIL_DOMAIN || "vaidore.com"}>`;
    return [...new Set([f && !FREE_MAIL.test(f) ? f : own, own, "Vaidore <onboarding@resend.dev>"])];
  };
  const mailReplyTo = () => {
    const f = String(env.MAIL_FROM || "");
    return FREE_MAIL.test(f) ? f.match(/<([^>]+)>/)?.[1] || f.trim() : "";
  };
  async function sendMail({ to, subject, html, idem, replyTo }) {
    if (!env.RESEND_API_KEY || !to) return false;
    const reply = [replyTo, mailReplyTo()].find(x => x && /@/.test(x) && !/@vaidore\.com$/i.test(x)) || replyTo;
    for (const [i, from] of mailFroms().entries()) {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json", ...(idem ? { "Idempotency-Key": i ? `${idem}-${i}` : idem } : {}) },
        body: JSON.stringify({ from, to: [].concat(to), subject, html, ...(reply && /@/.test(reply) ? { reply_to: reply } : {}) })
      });
      if (r.ok) return true;
      const txt = await r.text().catch(() => "");
      console.error("Resend", r.status, from, txt);
      // Kitas siuntėjas - tik jei atmestas pats siuntėjas (domenas nepatvirtintas)
      if (!(r.status === 403 || r.status === 422) || !/domain|from|sender|verify|authorized/i.test(txt)) return false;
    }
    return false;
  }
  const wrapMail = (inner, lang = "lt") => `<div lang="${langOf(lang)}" style="font-family:-apple-system,Segoe UI,Arial,sans-serif;font-size:15px;line-height:1.5;color:#0F172A">${inner}</div>`;
  function ownerMail(o, credit) {
    const $ = c => eurTxt(c, "lt", o.currency);
    const rows = o.items.map(i => `<tr><td>${escHtml(i.name)}</td><td align="right">${i.qty}</td><td align="right">${$(i.total)}</td></tr>`).join("");
    return wrapMail(`<h2 style="margin:0 0 8px">Naujas užsakymas ${o.ref} - ${$(o.amount_total)}</h2>
<p><b>Pirkėjas:</b> ${escHtml(o.name)} · ${escHtml(o.email)} · ${escHtml(o.phone)}${{ en: " · kalba: anglų (EN)", pl: " · kalba: lenkų (PL)" }[o.lang] || ""}${o.domain ? ` · ${escHtml(o.domain)}` : ""}</p>
<p><b>Pristatymas:</b> ${escHtml(o.shipping.method)} - ${escHtml(o.shipping.locker ? o.shipping.locker : o.shipping.address || "-")}${o.shipping.country ? ` (${escHtml(o.shipping.country)})` : ""} (${$(o.amount_shipping)})</p>
${o.tax_id ? `<p><b>Pirkėjas - įmonė, PVM kodas:</b> ${escHtml(o.tax_id)} (sąskaita faktūra)</p>` : ""}${o.amount_tax ? `<p>PVM: ${$(o.amount_tax)}</p>` : ""}
${o.gift ? `<p><b>Dovanų pakavimas.</b> Rašteliukas: ${escHtml(o.gift.note || "-")}</p>` : ""}
<table cellpadding="6" style="border-collapse:collapse;min-width:360px">${rows}</table>
${credit ? `<p>Pirkėjui sukurtas mėginukų kodas <b>${credit.code}</b> (${$(credit.amount)}).</p>` : ""}
<p><a href="${siteUrl()}/admin/uzsakymai">Atidaryti administravimo skydelyje</a></p>`);
  }

  // v39: patvirtinimo laiškas pirkėjui jo kalba - prekės (su pakavimu), pristatymas, PVM, mėginukų kodas, rekvizitai
  const btn = (href, label) => `<p style="margin:22px 0"><a href="${href}" style="display:inline-block;background:#000;color:#fff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px">${label}</a></p>`;
  function mailFoot(S, lang, L) {
    const co = companyLine(S, lang);
    return `<p style="margin-top:28px;font-size:13px;color:#555">${tx(lang, "questions")} · <a href="${linkTo(L, lang, "salygos")}" style="color:#555">${tx(lang, "terms")}</a>${co ? `<br />${escHtml(co)}` : ""}</p>`;
  }
  function customerMail(s, order, S, credit, L) {
    const cur = order.currency || "EUR";
    const lang = order.lang;
    const shop = S.shop || "Vaidore";
    const days = String(S.dispatch || "").match(/\d+(?:\s*-\s*\d+)?/)?.[0]?.replace(/\s/g, "") || "1-2";
    const td = 'style="padding:8px 0;border-bottom:1px solid #eee"';
    const rows = (s.line_items?.data || [])
      .map(li => `<tr><td ${td}>${escHtml(li.description)}</td><td ${td} align="center">${li.quantity}</td><td ${td} align="right">${eurTxt(li.amount_total, lang, cur)}</td></tr>`)
      .join("");
    const carrier = order.shipping.carrier ? tx(lang, order.shipping.carrier) : "";
    const tax = s.total_details?.amount_tax || 0;
    const where = order.shipping.locker || order.shipping.address || "";
    const until = credit ? new Date(credit.expires * 1000).toLocaleDateString({ en: "en-GB", pl: "pl-PL" }[lang] || "lt-LT") : "";
    return wrapMail(
      `<h2 style="margin:0 0 10px;font-size:22px">${tx(lang, "confirmHead")}</h2>
<p>${tx(lang, "hello")}${order.name ? `, ${escHtml(order.name.split(" ")[0])}` : ""}! ${tx(lang, "confirmBody", { ref: order.ref, days })}</p>
<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;max-width:560px;margin:14px 0">
<tr><th align="left" style="font-size:13px;color:#555;padding-bottom:6px">${tx(lang, "item")}</th><th style="font-size:13px;color:#555;padding-bottom:6px">${tx(lang, "qty")}</th><th align="right" style="font-size:13px;color:#555;padding-bottom:6px">${tx(lang, "sum")}</th></tr>
${rows}
<tr><td ${td}>${tx(lang, "shippingLbl")}${carrier ? ` · ${escHtml(carrier)}` : ""}</td><td ${td}></td><td ${td} align="right">${eurTxt(order.amount_shipping, lang, cur)}</td></tr>
<tr><td style="padding:10px 0"><b>${tx(lang, "totalLbl")}</b></td><td></td><td align="right" style="padding:10px 0"><b>${eurTxt(order.amount_total, lang, cur)}</b></td></tr>
${tax ? `<tr><td style="color:#555;font-size:13px">${tx(lang, "vatLbl")}</td><td></td><td align="right" style="color:#555;font-size:13px">${eurTxt(tax, lang, cur)}</td></tr>` : ""}
</table>
${where ? `<p><b>${tx(lang, "deliverTo")}:</b> ${escHtml(where)}</p>` : ""}
${order.gift ? `<p><b>${tx(lang, "giftLbl")}.</b>${order.gift.note ? ` ${tx(lang, "giftNote")}: „${escHtml(order.gift.note)}“` : ""}</p>` : ""}
${credit ? `<div style="border:1px solid #ddd;border-radius:14px;padding:14px 16px;margin:18px 0"><p style="margin:0 0 6px"><b>${tx(lang, "creditHead")}</b></p><p style="margin:0">${tx(lang, "creditLine", { code: credit.code, amount: eurTxt(credit.amount, lang, cur), until })}</p></div>` : ""}
${btn(linkTo(L, lang, "paskyra/uzsakymai"), tx(lang, "myOrders"))}
<p style="font-size:13px;color:#555">${tax ? "" : `${tx(lang, "vatIncl")} `}${tx(lang, "receiptNote")}</p>${mailFoot(S, lang, L)}`,
      lang
    );
  }

  // ── Stripe webhook ────────────────────────────────────
  async function webhook(req) {
    const raw = await req.text();
    if (!(await verifySignature(raw, req.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET))) return json(400, { error: "Neteisingas parašas" });
    let event;
    try {
      event = JSON.parse(raw);
    } catch {
      return json(400, { error: "Neteisingas JSON" });
    }
    const obj = event.data?.object || {};
    try {
      if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") return json(200, await onPaid(obj.id));
      if (event.type === "checkout.session.async_payment_failed") return json(200, await onPayFailed(obj.id));
      if (event.type === "charge.refunded") return json(200, await onRefunded(obj));
      if (event.type === "charge.dispute.created") return json(200, await onDispute(obj));
      if (event.type === "checkout.session.expired") return json(200, await growth().onExpired(obj)); // v71
      return json(200, { ok: true, ignored: event.type });
    } catch (err) {
      console.error("webhook", event.type, err.status, err.message);
      return json(500, { error: "Apdoroti nepavyko" }); // Stripe pakartos
    }
  }
  // Apmokėta: užsakymas (vieną kartą), mėginukų kodas, laiškai savininkui ir pirkėjui (vieną kartą - orders.mailed)
  async function onPaid(id) {
    const s = await getSession(id);
    if (s.payment_status !== "paid") return { ok: true, pending: true };
    const mkt = s.metadata?.market || "";
    const [{ S }, L] = await Promise.all([loadShop("id", await loadMarket(mkt).catch(() => null)), linksFor(mkt).catch(() => null)]);
    const credit = await ensureCredit(s, S);
    const { inserted, order } = await recordOrder(s, credit);
    await growth().purchase(s, order, S); // v71: Meta Conversions API (Meta pati atmeta pasikartojančius - event_id)
    // Laiškai - vieną kartą (užsakymą galėjo jau įrašyti padėkos puslapis; Stripe gali pakartoti webhook)
    const [row] = (await db(`orders?stripe_session=eq.${encodeURIComponent(s.id)}&select=id,mailed`)) || [];
    if (row && !row.mailed) {
      await db(`orders?id=eq.${row.id}`, { method: "PATCH", body: { mailed: true } });
      const own = await sendMail({ to: env.ORDER_EMAIL_TO || S.company?.email, subject: `Užsakymas ${order.ref} - ${eurTxt(order.amount_total, "lt", order.currency)}${order.market && order.market !== "eu" ? ` · ${order.market.toUpperCase()}` : ""}`, html: ownerMail(order, credit), idem: `vd-owner-${s.id}`, replyTo: order.email });
      const cust = !order.email || await sendMail({
          to: order.email,
          subject: tx(order.lang, "confirmSubject", { shop: S.shop || "Vaidore", ref: order.ref }),
          html: customerMail(s, order, S, credit, L),
          idem: `vd-confirm-${s.id}`,
          replyTo: S.company?.email
        });
      // v41: nepavyko išsiųsti - pažymima iš naujo, kad kitas kartas (Stripe pakartojimas, padėkos puslapis) bandytų vėl
      if (!own || !cust) await db(`orders?id=eq.${row.id}`, { method: "PATCH", body: { mailed: false } });
    }
    return { ok: true, inserted, mailed: !!row && !row.mailed, credit: !!credit };
  }
  // Atidėtas mokėjimas (pvz. banko pavedimas) nepavyko - užsakymas neįrašytas; pirkėjui - laiškas su nuoroda į krepšelį
  async function onPayFailed(id) {
    const s = await getSession(id);
    const email = s.customer_details?.email;
    if (!email) return { ok: true, mailed: false };
    const lang = langOf(s.metadata?.lang);
    const mkt = s.metadata?.market || "";
    const [{ S }, L] = await Promise.all([loadShop("id", await loadMarket(mkt).catch(() => null)), linksFor(mkt).catch(() => null)]);
    const mailed = await sendMail({
      to: email,
      subject: tx(lang, "payFailedSubject", { shop: S.shop || "Vaidore" }),
      html: wrapMail(`<p>${tx(lang, "hello")}!</p><p>${tx(lang, "payFailedBody")}</p>${btn(linkTo(L, lang, "krepselis"), tx(lang, "toCart"))}${mailFoot(S, lang, L)}`, lang),
      idem: `vd-payfail-${s.id}`,
      replyTo: S.company?.email
    });
    return { ok: true, mailed };
  }
  // Pinigai grąžinti (administravime arba Stripe skydelyje; ir dalinai): orders.amount_refunded, visa suma - būsena
  // „refunded“ ir likučiai atgal (vd_refund_order). Laiškas pirkėjui - tik kai grąžinta suma padidėjo (pakartotiniai - ne).
  async function onRefunded(ch) {
    const pi = typeof ch.payment_intent === "string" ? ch.payment_intent : ch.payment_intent?.id;
    if (!pi) return { ok: true, order: false };
    const [o] = (await db(`orders?payment_intent=eq.${encodeURIComponent(pi)}&select=*`)) || [];
    if (!o) return { ok: true, order: false };
    const total = Number(ch.amount_refunded) || 0;
    const before = Number(o.amount_refunded) || 0;
    const full = ch.refunded === true || total >= o.amount_total;
    if (full && o.status !== "refunded") await db("rpc/vd_refund_order", { method: "POST", body: { order_id: o.id } });
    if (total <= before) return { ok: true, order: true, mailed: false };
    await db(`orders?id=eq.${o.id}`, { method: "PATCH", body: { amount_refunded: total, refunded_at: new Date().toISOString() } });
    const [{ S }, L] = await Promise.all([loadShop("id", await loadMarket(o.market).catch(() => null)), linksFor(o.market).catch(() => null)]);
    const lang = langOf(o.lang);
    const amount = eurTxt(total - before, lang, o.currency);
    const mailed = o.email
      ? await sendMail({
          to: o.email,
          subject: tx(lang, "refundSubject", { shop: S.shop || "Vaidore", amount, ref: o.ref }),
          html: wrapMail(`<p>${tx(lang, "hello")}${o.name ? `, ${escHtml(o.name.split(" ")[0])}` : ""}!</p><p>${tx(lang, "refundBody", { amount, ref: o.ref })}${full ? ` ${tx(lang, "refundAll")}` : ""}</p>${mailFoot(S, lang, L)}`, lang),
          idem: `vd-refund-${o.id}-${total}`,
          replyTo: S.company?.email
        })
      : false;
    return { ok: true, order: true, refunded: total, full, mailed };
  }
  // Ginčas (chargeback): pažymima užsakyme, savininkui - laiškas (atsakyti reikia Stripe skydelyje iki termino)
  async function onDispute(dp) {
    const pi = typeof dp.payment_intent === "string" ? dp.payment_intent : dp.payment_intent?.id;
    const [o] = pi ? (await db(`orders?payment_intent=eq.${encodeURIComponent(pi)}&select=*`)) || [] : [];
    const due = dp.evidence_details?.due_by ? new Date(dp.evidence_details.due_by * 1000).toLocaleDateString("lt-LT") : "";
    if (o) await db(`orders?id=eq.${o.id}`, { method: "PATCH", body: { dispute: { id: dp.id, reason: dp.reason || "", amount: dp.amount || 0, status: dp.status || "", due_by: dp.evidence_details?.due_by || null } } });
    const { S } = await loadShop();
    await sendMail({
      to: env.ORDER_EMAIL_TO || S.company?.email,
      subject: `Ginčas dėl mokėjimo${o ? ` - užsakymas ${o.ref}` : ""} (${eurTxt(dp.amount || 0, "lt", dp.currency)})`,
      html: wrapMail(
        `<h2 style="margin:0 0 8px">Pirkėjas užginčijo mokėjimą</h2><p>${o ? `Užsakymas <b>${o.ref}</b> · ${escHtml(o.name)} · ${escHtml(o.email)}<br />` : ""}Suma: <b>${eurTxt(dp.amount || 0, "lt", dp.currency)}</b> · priežastis: ${escHtml(dp.reason || "-")}${due ? ` · atsakyti iki <b>${due}</b>` : ""}</p><p>Įrodymus (siuntos nr., pristatymo patvirtinimą, susirašinėjimą) pateikite Stripe skydelyje: <a href="https://dashboard.stripe.com/${dp.livemode === false ? "test/" : ""}disputes/${escHtml(dp.id || "")}">atidaryti ginčą</a>.</p>`
      ),
      idem: `vd-dispute-${dp.id}`
    });
    return { ok: true, order: !!o };
  }

  // ── Administratoriaus veiksmai (teisę tikrina is_admin()) ──
  async function admin(req) {
    const user = await userFrom(req);
    if (!(await isAdmin(user))) return json(403, { error: "Tik administratoriui" });
    const body = (await req.json().catch(() => null)) || {};
    const { S } = await loadShop();
    const getOrder = async id => (await db(`orders?id=eq.${encodeURIComponent(id)}&select=*`))?.[0];
    if (body.action === "ship") {
      const o = await getOrder(body.order_id);
      if (!o) return json(404, { error: "Užsakymas nerastas" });
      const tracking = clean(body.tracking, 80);
      await db(`orders?id=eq.${o.id}`, { method: "PATCH", body: { status: "shipped", tracking: tracking || null, shipped_at: new Date().toISOString() } });
      const lang = langOf(o.lang);
      const mailed = o.email
        ? await sendMail({
            to: o.email,
            subject: tx(lang, "shipSubject", { shop: S.shop || "Vaidore", ref: o.ref }),
            html: wrapMail(
              `<p>${tx(lang, "hello")}${o.name ? `, ${escHtml(o.name.split(" ")[0])}` : ""}!</p><p>${tx(lang, "shipBody", { ref: o.ref })}${tracking ? `. ${tx(lang, "tracking")}: <b>${escHtml(tracking)}</b>` : ""}.</p><p>${escHtml(
                o.shipping?.locker ? `${tx(lang, "locker")}: ${o.shipping.locker}` : o.shipping?.address || ""
              )}</p><p><a href="${linkTo(await linksFor(o.market).catch(() => null), lang, "paskyra/uzsakymai")}" style="color:#000;font-weight:700">${tx(lang, "myOrders")}</a></p>`,
              lang
            ),
            idem: `vd-ship-${o.id}-${tracking}`
          })
        : false;
      return json(200, { ok: true, mailed });
    }
    if (body.action === "refund") {
      const o = await getOrder(body.order_id);
      if (!o) return json(404, { error: "Užsakymas nerastas" });
      if (o.status === "refunded") return json(409, { error: "Pinigai jau grąžinti" });
      if (!o.payment_intent) return json(409, { error: "Nėra mokėjimo" });
      // v39: dalinis grąžinimas - amount (centais); be jo ar visa likusi suma - visas grąžinimas + likučiai atgal.
      // Laišką pirkėjui ir orders.amount_refunded tvarko webhook „charge.refunded“ (tas pats ir grąžinus Stripe skydelyje).
      const left = o.amount_total - (Number(o.amount_refunded) || 0);
      const amount = body.amount == null ? left : Math.round(Number(body.amount));
      if (!(amount >= 1 && amount <= left)) return json(400, { error: `Suma - nuo 0,01 iki ${eurTxt(left, "lt", o.currency)}` });
      const partial = amount < left;
      const re = await stripe("refunds", {
        method: "POST",
        idem: `vd-refund-${o.id}-${Number(o.amount_refunded) || 0}-${amount}`,
        params: { payment_intent: o.payment_intent, ...(partial || o.amount_refunded ? { amount } : {}), reason: "requested_by_customer", metadata: { order: o.ref } }
      });
      if (!partial) await db("rpc/vd_refund_order", { method: "POST", body: { order_id: o.id } });
      return json(200, { ok: true, partial, amount, refund: re?.id || null });
    }
    if (body.action === "restock-notify") {
      const p = (await db(`products?id=eq.${encodeURIComponent(body.product_id)}&select=*`))?.[0];
      if (!p) return json(404, { error: "Kvapas nerastas" });
      const list = (await db(`restock_requests?product_id=eq.${encodeURIComponent(p.id)}&notified=eq.false&select=*`)) || [];
      let sent = 0;
      for (const r of list) {
        const lang = langOf(r.lang);
        const name = loc(lang, p, "name");
        const ok = await sendMail({
          to: r.email,
          subject: tx(lang, "restockSubject", { name }),
          html: wrapMail(
            `<p>${tx(lang, "hello")}!</p><p>${tx(lang, "restockBody", { name: escHtml(name) })}</p><p><a href="${linkOf(lang, productPath(lang, p))}" style="color:#000;font-weight:700">${tx(lang, "view")}</a></p>`,
            lang
          ),
          idem: `vd-restock-${r.id}`
        });
        if (ok) {
          sent++;
          await db(`restock_requests?id=eq.${r.id}`, { method: "PATCH", body: { notified: true } });
        }
      }
      return json(200, { ok: true, sent, total: list.length, mail: !!env.RESEND_API_KEY });
    }
    // v58: atsiliepimo nuotraukos šalinimas ir atsiliepimo ištrynimas kartu su nuotraukomis (Storage - tik serveris)
    if (body.action === "review-photo-delete" || body.action === "review-delete") {
      const r = (await db(`reviews?id=eq.${encodeURIComponent(String(body.review_id || ""))}&select=id,photos`))?.[0];
      if (!r) return json(404, { error: "Atsiliepimas nerastas" });
      if (body.action === "review-delete") {
        await removeReviewFiles(r.photos);
        await db(`reviews?id=eq.${r.id}`, { method: "DELETE" });
        return json(200, { ok: true });
      }
      const url = String(body.url || "");
      const photos = (r.photos || []).filter(u => u !== url);
      if (photos.length === (r.photos || []).length) return json(404, { error: "Nuotrauka nerasta" });
      await removeReviewFiles([url]);
      await db(`reviews?id=eq.${r.id}`, { method: "PATCH", body: { photos } });
      return json(200, { ok: true, photos });
    }
    if (body.action === "newsletter-send") return sendNewsletter(S, { ...body, to: user.email });
    if (body.action === "growth-status") return json(200, await growth().status()); // v71
    if (body.action === "rebuild") {
      const done = [];
      if (env.GITHUB_TOKEN) {
        const repo = env.GITHUB_REPO || "vakomb/vaidore";
        const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/pages.yml/dispatches`, {
          method: "POST",
          headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "vaidore" },
          body: JSON.stringify({ ref: "main" })
        });
        if (r.ok) done.push("GitHub Pages");
      }
      if (env.VERCEL_DEPLOY_HOOK) {
        const r = await fetch(env.VERCEL_DEPLOY_HOOK, { method: "POST" });
        if (r.ok) done.push("Vercel");
      }
      return json(200, { ok: true, done });
    }
    return json(400, { error: "Nežinomas veiksmas" });
  }

  // ── Naujienlaiškis: sveikinimo laiškas (vieną kartą) ir atsisakymas pagal raktą iš laiško ──
  const unsubUrl = (token, lang = "lt") =>
    lang === "en"
      ? `${siteUrl()}/en/newsletter?unsubscribe=${encodeURIComponent(token)}`
      : lang === "pl"
        ? linkOf("pl", `newsletter?wypisz=${encodeURIComponent(token)}`)
        : `${siteUrl()}/naujienlaiskis?atsisakyti=${encodeURIComponent(token)}`;
  // v73: „Peržiūrėti kvapus“ laiškuose - visos prekės kalba
  const browseUrl = lang => (lang === "en" ? `${siteUrl()}/en/all-products` : lang === "pl" ? linkOf("pl", "wszystkie-produkty") : `${siteUrl()}/visos-prekes`);
  const newsFooter = (S, token, lang = "lt") =>
    `<p style="margin-top:28px;font-size:12px;color:#6b6b6b">${tx(lang, "newsFoot", { shop: escHtml(S.shop || "Vaidore") })} <a href="${unsubUrl(token, lang)}" style="color:#6b6b6b">${tx(lang, "unsubscribe")}</a></p>`;
  async function newsletter(req) {
    const body = (await req.json().catch(() => null)) || {};
    if (body.action === "welcome") {
      const email = clean(body.email, 254).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json(400, { error: "Blogas el. paštas" });
      const row = (await db(`newsletter?email=ilike.${encodeURIComponent(email)}&select=*`))?.[0];
      if (!row || row.welcomed_at || row.unsubscribed_at) return json(200, { ok: true });
      const { S } = await loadShop();
      const lang = langOf(row.lang);
      const ok = await sendMail({
        to: row.email,
        subject: tx(lang, "welcomeSubject", { shop: S.shop || "Vaidore" }),
        html: wrapMail(
          `<p>${tx(lang, "hello")}!</p><p>${tx(lang, "welcomeBody")}</p><p><a href="${browseUrl(lang)}" style="color:#000;font-weight:700">${tx(lang, "browse")}</a></p>${await growth().welcomeHTML(S, lang, row.market)}${newsFooter(S, row.token, lang)}`,
          lang
        ),
        idem: `vd-news-welcome-${row.id}`
      });
      if (ok) await db(`newsletter?id=eq.${row.id}`, { method: "PATCH", body: { welcomed_at: new Date().toISOString() } });
      return json(200, { ok: true, mailed: ok });
    }
    if (body.action === "unsubscribe") {
      const token = String(body.token || "");
      if (token.startsWith("m.")) return growth().optout(token); // v71: priminimų ir pasiūlymų laiškų atsisakymas
      if (!/^[0-9a-f-]{36}$/i.test(token)) return json(400, { error: "Bloga nuoroda" });
      const rows = await db(`newsletter?token=eq.${token}&unsubscribed_at=is.null`, { method: "PATCH", body: { unsubscribed_at: new Date().toISOString() }, prefer: "return=representation" });
      return json(200, { ok: true, done: !!rows?.length });
    }
    return json(400, { error: "Nežinomas veiksmas" });
  }
  // Laiškas visiems prenumeratoriams (administratorius): Resend „batch“ - po 100 laiškų viename užklausime
  // v33e: lang - „lt“ / „en“ (tik tos kalbos prenumeratoriams), kitaip - visiems; nuorodos ir poraštė - gavėjo kalba
  async function sendNewsletter(S, { subject, text, test, to, lang: only }) {
    subject = clean(subject, 150);
    text = String(text || "").slice(0, 20000);
    if (!subject || !text.trim()) return json(400, { error: "Įrašykite temą ir tekstą" });
    if (!env.RESEND_API_KEY) return json(409, { error: "Laiškų siuntimas neprijungtas (RESEND_API_KEY)" });
    const html = (token, lang) =>
      wrapMail(
        `${text
          .split(/\n{2,}/)
          .map(p => `<p>${escHtml(p).replace(/\n/g, "<br />")}</p>`)
          .join("")}<p><a href="${browseUrl(lang)}" style="color:#000;font-weight:700">${tx(lang, "visit", { shop: escHtml(S.shop || "Vaidore") })}</a></p>${newsFooter(S, token, lang)}`,
        lang
      );
    const filter = LANGS.includes(only) ? `&lang=eq.${only}` : "";
    const list = test
      ? [{ email: to, token: "00000000-0000-4000-8000-000000000000", lang: LANGS.includes(only) ? only : "lt" }]
      : (await db(`newsletter?unsubscribed_at=is.null${filter}&select=*&order=created_at.asc`)) || [];
    let sent = 0;
    for (let i = 0; i < list.length; i += 100) {
      const chunk = list.slice(i, i + 100);
      const r = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify(
          chunk.map(x => ({
            from: mailFroms()[0],
            to: [x.email],
            subject,
            html: html(x.token, langOf(x.lang)),
            headers: { "List-Unsubscribe": `<${unsubUrl(x.token, langOf(x.lang))}>` }
          }))
        )
      });
      if (r.ok) sent += chunk.length;
      else console.error("Resend batch", r.status, await r.text().catch(() => ""));
    }
    return json(200, { ok: true, sent, total: list.length });
  }

  // ── v57: atsiliepimai - rašyti gali visi (svečiai ir prisijungę), skelbiama tik po peržiūros administravime ──
  // Apsauga nuo šlamšto: paslėptas laukas (hp), per greitas pateikimas (ms), nuorodos tekste, riba pagal IP (maiša, ne
  // pats adresas) - 5 per valandą, 20 per parą; tas pats tekstas tai pačiai prekei - neįrašomas antrą kartą.
  // „Patvirtintas pirkėjas“ - automatiškai, jei rastas apmokėtas užsakymas su šia preke (prisijungusio paskyra / el. paštas
  // arba svečio nurodytas el. paštas); administratorius gali pakeisti. Svečiui atsakyme to nesakome (kad per formą nebūtų
  // galima sužinoti, ką pirko kitas žmogus). El. paštas ir IP maiša - atskiroje lentelėje review_private (mato tik administratorius).
  const REVIEW_PAID = "(paid,packed,shipped,delivered)";
  const ilikeExact = v => encodeURIComponent(String(v).replace(/[\\%_]/g, m => `\\${m}`));
  async function ipHash(req) {
    const ip = (req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
    if (!ip) return null;
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`vd-review:${SECRET.slice(-16)}:${ip}`));
    return [...new Uint8Array(buf)].slice(0, 16).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  // v58: nuotraukos - data:image/(webp|jpeg|png);base64, iki 1,5 MB, formatas tikrinamas pagal pirmuosius baitus
  const REVIEW_PHOTOS = 5;
  const PHOTO_MAX = 1.5 * 1024 * 1024;
  const PHOTO_MAGIC = {
    webp: b => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50,
    jpeg: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
    png: b => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
  };
  function decodePhoto(v) {
    const m = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(v || ""));
    if (!m || m[2].length > Math.ceil((PHOTO_MAX * 4) / 3) + 4) return null;
    let bin;
    try {
      bin = atob(m[2]);
    } catch {
      return null;
    }
    if (bin.length < 64 || bin.length > PHOTO_MAX) return null;
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return PHOTO_MAGIC[m[1]](bytes) ? { type: `image/${m[1]}`, ext: m[1] === "jpeg" ? "jpg" : m[1], bytes } : null;
  }
  const REVIEW_PUB = () => `${SB_URL}/storage/v1/object/public/reviews/`;
  async function removeReviewFiles(urls) {
    const paths = (urls || []).filter(u => String(u).startsWith(REVIEW_PUB())).map(u => String(u).slice(REVIEW_PUB().length));
    if (!paths.length) return;
    const r = await fetch(`${SB_URL}/storage/v1/object/reviews`, { method: "DELETE", headers: svcHeaders({ "Content-Type": "application/json" }), body: JSON.stringify({ prefixes: paths }) }).catch(() => null);
    if (!r?.ok) console.error("review files delete", r?.status);
  }
  async function review(req) {
    const body = (await req.json().catch(() => null)) || {};
    const lang = langOf(body.lang);
    if (String(body.hp || "").trim()) return json(200, { ok: true }); // robotas - tyliai, nieko neįrašome
    const ms = Number(body.ms);
    if (Number.isFinite(ms) && ms >= 0 && ms < 2500) return fail(429, lang, "review_wait");
    const { S, BY_ID } = await loadShop();
    const pid = String(body.product_id || "");
    const p = BY_ID.get(pid);
    if (!p) return fail(404, lang, "review_product");
    const rating = Math.round(Number(body.rating));
    if (!(rating >= 1 && rating <= 5)) return fail(400, lang, "review_rating");
    const name = plain(clean(body.name, 60));
    if (!name) return fail(400, lang, "review_name");
    const text = plain(
      String(body.text ?? "")
        .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
    ).slice(0, 1200);
    if (text.length < 10) return fail(400, lang, "review_short");
    if (/(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|ru|xyz|top|info|biz|io|link)\b)/i.test(`${name} ${text}`)) return fail(400, lang, "review_links");
    const email = clean(body.email, 254).toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail(400, lang, "review_email");
    const rawPhotos = Array.isArray(body.photos) ? body.photos : [];
    if (rawPhotos.length > REVIEW_PHOTOS) return fail(400, lang, "review_photos_max");
    const photos = rawPhotos.map(decodePhoto);
    if (photos.some(x => !x)) return fail(400, lang, "review_photo_bad");
    const user = await userFrom(req);
    const ip = await ipHash(req);
    if (ip) {
      const since = h => new Date(Date.now() - h * 3600e3).toISOString();
      const [hour, day] = await Promise.all([
        db(`review_private?select=review_id&ip_hash=eq.${ip}&created_at=gte.${encodeURIComponent(since(1))}`).catch(() => []),
        db(`review_private?select=review_id&ip_hash=eq.${ip}&created_at=gte.${encodeURIComponent(since(24))}`).catch(() => [])
      ]);
      if ((hour?.length || 0) >= 5 || (day?.length || 0) >= 20) return fail(429, lang, "review_limit");
    }
    // Tas pats tekstas tai pačiai prekei (dvigubas paspaudimas, pakartotinis siuntimas) - jau yra
    const dup = await db(`reviews?select=id&product_id=eq.${encodeURIComponent(pid)}&text=eq.${encodeURIComponent(text)}&limit=1`).catch(() => []);
    if (dup?.length) return json(200, { ok: true, duplicate: true });
    // Apmokėtas užsakymas su šia preke → „Patvirtintas pirkėjas“
    const mail = user?.email_confirmed_at || user?.confirmed_at ? String(user.email || "").toLowerCase() : "";
    const who = [user ? `user_id.eq.${user.id}` : "", mail ? `email.ilike.${ilikeExact(mail)}` : "", email && email !== mail ? `email.ilike.${ilikeExact(email)}` : ""].filter(Boolean);
    let order = null;
    if (who.length)
      order =
        (
          await db(`orders?select=id&status=in.${REVIEW_PAID}&product_ids=cs.${encodeURIComponent(`{"${pid}"}`)}&or=(${who.join(",")})&order=created_at.desc&limit=1`).catch(() => [])
        )?.[0] || null;
    // Nuotraukos - į viešą aplanką „reviews“ (atsitiktinis aplanko vardas); nepavykusi - praleidžiama
    const folder = crypto.randomUUID();
    const urls = [];
    for (const [i, ph] of photos.entries()) {
      const path = `${folder}/${i + 1}.${ph.ext}`;
      const up = await fetch(`${SB_URL}/storage/v1/object/reviews/${path}`, {
        method: "POST",
        headers: svcHeaders({ "Content-Type": ph.type, "Cache-Control": "max-age=31536000" }),
        body: ph.bytes
      }).catch(() => null);
      if (up?.ok) urls.push(`${REVIEW_PUB()}${path}`);
      else console.error("review photo", up?.status, await up?.text().catch(() => ""));
    }
    const row = (
      await db("reviews", {
        method: "POST",
        body: { product_id: pid, user_id: user?.id || null, name, text, rating, status: "pending", verified: !!order, order_id: order?.id || null, lang, ...(urls.length ? { photos: urls } : {}) },
        prefer: "return=representation"
      })
    )?.[0];
    if (!row) throw new Error("review insert");
    await db("review_private", { method: "POST", body: { review_id: row.id, email: email || (user?.email ? String(user.email).toLowerCase() : null), ip_hash: ip } }).catch(err =>
      console.error("review_private", err.message)
    );
    // Laiškas savininkui - naujas atsiliepimas laukia peržiūros
    const to = env.ORDER_EMAIL_TO || S.company?.email;
    if (to)
      await sendMail({
        to,
        subject: `Naujas atsiliepimas ${"★".repeat(rating)}${"☆".repeat(5 - rating)} - ${plain(p.name)}`,
        html: wrapMail(`<h2 style="margin:0 0 8px">Naujas atsiliepimas laukia peržiūros</h2>
<p><b>${escHtml(p.name)}</b> · ${"★".repeat(rating)}${"☆".repeat(5 - rating)}${order ? " · patvirtintas pirkėjas (rastas užsakymas)" : ""}</p>
<blockquote style="margin:12px 0;padding:12px 16px;border-left:3px solid #000;background:#f6f6f6">${escHtml(text).replace(/\n/g, "<br />")}</blockquote>
${urls.length ? `<p>${urls.map(u => `<img src="${escHtml(u)}" alt="" width="96" height="96" style="width:96px;height:96px;object-fit:cover;border-radius:8px;margin:0 6px 6px 0" />`).join("")}</p>` : ""}
<p>${escHtml(name)}${email || user?.email ? ` · ${escHtml(email || user.email)}` : ""}${{ en: " · parašyta angliškai", pl: " · parašyta lenkiškai" }[lang] || ""}</p>
${btn(`${siteUrl()}/admin/atsiliepimai`, "Peržiūrėti ir paskelbti")}`),
        idem: `vd-review-${row.id}`,
        replyTo: email || user?.email || undefined
      }).catch(() => false);
    return json(200, { ok: true, photos: urls.length, ...(user ? { verified: !!order } : {}) });
  }

  // ── Paskyra: ištrynimas (BDAR) ─────────────────────────
  // ── v40: nuolaidos kodas (krepšelyje) - grąžina nuolaidą, jei kodas galioja (kodų sąrašas viešai nematomas) ──
  async function promo(req) {
    const body = await req.json().catch(() => null);
    const lang = langOf(body?.lang);
    const code = promoCode(body?.code);
    if (!code || code.length < 3) return fail(400, lang, "code_invalid");
    const { promos } = await loadPromos();
    const market = /^[a-z]{2,8}$/.test(String(body?.market || "")) ? body.market : "";
    const p = promos.find(x => x.code === code && promoLive(x, { codes: [code], market }));
    if (!p) return fail(404, lang, "code_invalid");
    const { used, limit, ...pub } = p;
    return json(200, { promo: pub });
  }

  async function account(req) {
    const user = await userFrom(req);
    if (!user) return json(401, { error: "Prisijunkite" });
    const body = (await req.json().catch(() => null)) || {};
    if (body.action !== "delete") return json(400, { error: "Nežinomas veiksmas" });
    const r = await fetch(`${SB_URL}/auth/v1/admin/users/${user.id}`, { method: "DELETE", headers: svcHeaders({}) });
    if (!r.ok) return json(502, { error: "Nepavyko ištrinti" });
    return json(200, { ok: true });
  }

  // v71: augimo įrankiai (_shared/growth.js) - sukuriami pirmą kartą prireikus (kai visos pagalbinės jau apibrėžtos)
  let G = null;
  const growth = () =>
    (G ||= createGrowth({ env, db, stripe, sendMail, wrapMail, btn, mailFoot, loadShop, siteUrl, linkOf, productPath, escHtml, eurTxt, langOf, json, secret: SECRET }));
  const cron = req => growth().cron(req);

  return { checkout, orderInfo, webhook, admin, account, newsletter, promo, review, cron, ensureCredit, recordOrder };
}

// Stripe-Signature „t=…,v1=…“: HMAC-SHA256(secret, `${t}.${neapdorotas tekstas}`), ±5 min. Web Crypto - veikia Deno ir Node.
export async function verifySignature(raw, header, secret, now = Math.floor(Date.now() / 1000)) {
  if (!header || !secret) return false;
  let t = 0;
  const v1 = [];
  for (const kv of String(header).split(",")) {
    const [k, v] = kv.split("=");
    if (k === "t") t = Number(v);
    if (k === "v1") v1.push(v);
  }
  if (!t || !v1.length || Math.abs(now - t) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${raw}`)));
  const expected = [...sig].map(b => b.toString(16).padStart(2, "0")).join("");
  return v1.some(s => {
    if (s.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < s.length; i++) diff |= s.charCodeAt(i) ^ expected.charCodeAt(i);
    return diff === 0;
  });
}

// Bendras įvyniojimas: CORS, OPTIONS, klaidos
export function serve(handler) {
  return async req => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    try {
      return await handler(req);
    } catch (err) {
      console.error(err?.message || err);
      return json(500, { error: "Serverio klaida" });
    }
  };
}
