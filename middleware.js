// v33h: kalba pagal šalį (Vercel Routing Middleware - veikia tik Vercel; GitHub Pages kopijoje tą patį daro programėlė, 29-lang.js).
// Pradžios puslapis „/“: pirkėjas jau pasirinko kalbą (slapukas vaidore_lang) - gerbiame; kitaip pagal šalį iš IP
// (x-vercel-ip-country): Lietuva - lietuviškai, kitos šalys - 302 į /en. Paieškos robotams - nieko (abi versijos indeksuojamos,
// hreflang). Visada įrašomas funkcinis slapukas vaidore_country (krepšelyje ir sąlygose - pirkėjo šalis). IP adresas nesaugomas.
// v39c: sąlygos ir privatumas - kalba pagal pasirinkimą arba šalį; atėjus iš parduotuvės ar Stripe apmokėjimo (Referer) -
// nekeičiama, nes nuoroda jau tos kalbos, kuria pirkėjas pirko.
export const config = { matcher: ["/", "/salygos", "/privatumas", "/en/terms", "/en/privacy"] };
const BOT = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|embedly|quora|pinterest|vkshare|whatsapp|telegram|lighthouse|headless/i;
const LEGAL = { "/salygos": "/en/terms", "/privatumas": "/en/privacy" };
const LEGAL_LT = Object.fromEntries(Object.entries(LEGAL).map(([lt, en]) => [en, lt]));
const FROM_SHOP = /^https:\/\/(?:www\.)?vaidore\.com\/|^https:\/\/checkout\.stripe\.com\//;
const countryCookie = cc => (/^[A-Z]{2}$/.test(cc) ? `vaidore_country=${cc}; Max-Age=2592000; Path=/; SameSite=Lax; Secure` : "");
function go(request, path, cc) {
  const headers = new Headers({ Location: new URL(path, request.url).toString(), "Cache-Control": "private, no-store", Vary: "Cookie" });
  if (countryCookie(cc)) headers.append("Set-Cookie", countryCookie(cc));
  return new Response(null, { status: 302, headers });
}
export default function middleware(request) {
  if (request.method !== "GET") return;
  const ua = request.headers.get("user-agent") || "";
  if (BOT.test(ua)) return;
  const cookies = request.headers.get("cookie") || "";
  const chosen = cookies.match(/(?:^|;\s*)vaidore_lang=(lt|en)/)?.[1];
  const country = (request.headers.get("x-vercel-ip-country") || "").toUpperCase();
  const path = new URL(request.url).pathname.replace(/\/$/, "") || "/";
  let target = null;
  if (path === "/") {
    if (chosen ? chosen === "en" : !!country && country !== "LT") target = "/en";
  } else if (!FROM_SHOP.test(request.headers.get("referer") || "")) {
    const wantEn = chosen ? chosen === "en" : country ? country !== "LT" : null;
    if (wantEn === true && LEGAL[path]) target = LEGAL[path];
    if (wantEn === false && LEGAL_LT[path]) target = LEGAL_LT[path];
  }
  if (target) return go(request, target, country);
  // Be nukreipimo - tik šalies slapukas (jei jo dar nėra ar pasikeitė); puslapis rodomas kaip įprasta
  if (!countryCookie(country) || cookies.includes(`vaidore_country=${country}`)) return;
  // „x-middleware-next“ - tas pats, ką daro @vercel/functions next(): užklausa tęsiama, atsakymui pridedamas slapukas
  return new Response(null, { headers: { "x-middleware-next": "1", "Set-Cookie": countryCookie(country) } });
}
