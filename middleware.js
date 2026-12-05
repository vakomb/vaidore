// v71: rinkos pagal domeną (Vercel Routing Middleware). Rinka nustatoma TIK pagal domeną (Host): vaidore.lt - LT,
// vaidore.com - EU, vaidore.co.uk - UK, vaidore.pl - PL (v73) (sąrašas - src/data/markets.edge.js, surenkamas iš lentelės markets). Kalba -
// iš adreso: numatytoji rinkos kalba be priešdėlio, kitos - /lt/…, /en/…. Kiekvienos rinkos puslapiai - atskirame
// statiniame medyje site/_m/<rinka>/ (LT failai - šaknyje, EN - en/…), todėl lankytojas iš karto gauna savo rinkos HTML
// (be mirktelėjimo), o talpykla atskirta pagal rinką (skirtingi failai). Pagal IP niekur nenukreipiama - programėlė tik
// pasiūlo kitą rinką (43-market.js, slapukas vaidore_country). Peržiūra: Vercel peržiūros adresas / localhost -
// ?market=uk (slapukas vaidore_mk), tikrame domene - ?market=uk&preview=1 (sesijos slapukas vaidore_mk_pv, ?market=off - baigti).
// routeMarket() - gryna funkcija: ją naudoja ir vietinė peržiūra (tools/serve.mjs) bei testai.
import EDGE from "./src/data/markets.edge.js";

export const config = {
  matcher: ["/((?!assets/|img/|fonts/|data/|icons/|og/|admin|_vercel/|\\.well-known/|sw\\.js|favicon|manifest|catalog\\.json).*)"]
};

const BOT = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|embedly|quora|pinterest|vkshare|whatsapp|telegram|lighthouse|headless/i;
const LANGS = ["lt", "en", "pl"];
// v73: paskyros vidiniai adresai - vienas puslapis (programėlė)
const ACCOUNT = { lt: "paskyra", en: "en/account", pl: "pl/konto" };
// Pirmasis adreso segmentas: lietuviški ir angliški maršrutai (src/i18n/routes.json) - seniems adresams (vaidore.com/zvakes/x)
const SEG = { lt: [], en: [], pl: [], ...(EDGE.seg || {}) };
const LT_ONLY = new Set(SEG.lt.filter(s => !SEG.en.includes(s)));
const EN_ONLY = new Set(SEG.en.filter(s => !SEG.lt.includes(s)));
const SKIP = /^(?:assets|img|fonts|data|icons|og|_vercel|\.well-known)(?:\/|$)|^admin(?:\/|$)/;
const ASSET = /\.(?:js|mjs|css|map|png|jpe?g|webp|avif|gif|svg|ico|woff2?|ttf|json|webmanifest|pdf|mp4|webm)$/i;
const SPECIAL = new Set(["robots.txt", "sitemap.xml"]);

const cookieOf = (cookies, name) => (String(cookies || "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`)) || [])[1] || "";
const normHost = h =>
  String(h || "")
    .toLowerCase()
    .replace(/:\d+$/, "")
    .replace(/\.$/, "");

export function marketList(edge = EDGE) {
  return (edge.markets || []).map(m => ({ ...m, aliases: m.aliases || [], locales: (m.locales || [m.locale]).filter(l => LANGS.includes(l)) }));
}
// Domenas → rinka (be www.); null - nežinomas domenas (Vercel peržiūra, localhost)
export function marketByHost(host, list = marketList()) {
  const h = normHost(host).replace(/^www\./, "");
  return list.find(m => m.domain === h || m.aliases.includes(h)) || null;
}

/**
 * Užklausa → veiksmas. Grąžina null (nieko nedaryti), { redirect, status, cookies } arba { rewrite, market, lang, cookies }.
 * rewrite - kelias statiniame medyje („/_m/eu/en/candles/x“); cookies - Set-Cookie eilutės.
 */
export function routeMarket({ url, host, cookies = "", ua = "", country = "", method = "GET" }, { edge = EDGE, fallback = "" } = {}) {
  if (method !== "GET" && method !== "HEAD") return null;
  const u = new URL(url);
  const list = marketList(edge);
  const byCode = c => list.find(m => m.code === c) || null;
  const hostN = normHost(host || u.host);
  const set = [];
  const cc = String(country || "").toUpperCase();
  if (/^[A-Z]{2}$/.test(cc) && cookieOf(cookies, "vaidore_country") !== cc) set.push(`vaidore_country=${cc}; Max-Age=2592000; Path=/; SameSite=Lax; Secure`);
  const pathRaw = u.pathname;
  const p = decodeURIComponent(pathRaw).replace(/^\/+|\/+$/g, "");
  // Bendri failai (programėlė, nuotraukos, administravimas) - vieni visoms rinkoms
  if (SKIP.test(p) || (ASSET.test(p) && !SPECIAL.has(p) && !p.startsWith("feed/"))) return set.length ? { next: true, cookies: set } : null;
  // www.vaidore.lt ir vaidore.lt - ta pati rinka. v71b: www ↔ be www nukreipia TIK Vercel domenų nustatymai (Settings → Domains):
  // čia nukreipus į kitą pusę, nei nustatyta Vercel'yje, susidarytų begalinis ratas (vaidore.lt → www.vaidore.lt → vaidore.lt …)
  const own = marketByHost(hostN, list);
  // Peržiūra: ?market=<kodas> (tikrame domene - tik su &preview=1; ?market=off - baigti)
  const qm = u.searchParams.get("market");
  if (qm != null && (!own || u.searchParams.has("preview") || !byCode(qm))) {
    const clean = new URL(u);
    clean.searchParams.delete("market");
    clean.searchParams.delete("preview");
    const to = clean.pathname + clean.search + clean.hash;
    const m = byCode(qm);
    if (own) set.push(m && u.searchParams.get("preview") !== "0" ? `vaidore_mk_pv=${m.code}; Path=/; SameSite=Lax; Secure` : "vaidore_mk_pv=; Max-Age=0; Path=/; SameSite=Lax; Secure");
    else set.push(m ? `vaidore_mk=${m.code}; Max-Age=2592000; Path=/; SameSite=Lax` : "vaidore_mk=; Max-Age=0; Path=/; SameSite=Lax");
    return { redirect: to, status: 302, cookies: set, noStore: true };
  }
  const pv = own ? byCode(cookieOf(cookies, "vaidore_mk_pv")) : null;
  const market = pv || own || byCode(cookieOf(cookies, "vaidore_mk")) || byCode(fallback) || byCode(edge.main) || list[0];
  if (!market) return null;
  // Tiesioginiai medžio adresai (/_m/…) - nerodomi
  if (/^_m(?:\/|$)/.test(p)) return { rewrite: `/_m/${market.code}/__404`, market: market.code, lang: market.locale, cookies: set };
  if (SPECIAL.has(p) || p.startsWith("feed/")) return { rewrite: `/_m/${market.code}/${p}`, market: market.code, lang: market.locale, cookies: set };
  const def = market.locale;
  const langs = market.locales.length ? market.locales : [def];
  const pre = p.match(/^(lt|en|pl)(?:\/|$)/)?.[1] || "";
  const rest = pre ? p.slice(pre.length).replace(/^\/+/, "") : p;
  const seg = rest.split("/")[0];
  const real = !pv; // tikras lankytojas (ne peržiūra) - seni adresai nukreipiami į kitą rinką
  // Numatytosios kalbos priešdėlis nereikalingas: vaidore.com/en/candles → vaidore.com/candles
  if (pre && pre === def) return { redirect: `/${rest}${u.search}`, status: 301, cookies: set };
  // Kalba, kurios rinkoje nėra - į numatytąją
  if (pre && !langs.includes(pre)) return { redirect: `/${rest}${u.search}`, status: 301, cookies: set };
  if (!pre && seg) {
    // Senas lietuviškas adresas anglų rinkoje (vaidore.com/zvakes/x): į vaidore.lt (jei aktyvi) arba /lt/…
    if (def === "en" && LT_ONLY.has(seg)) {
      const lt = list.find(m => m.code === "lt" || m.locale === "lt");
      if (real && own && lt && lt.active && lt.code !== market.code) return { redirect: `https://${lt.domain}/${p}${u.search}`, status: 301, cookies: set };
      if (langs.includes("lt")) return { redirect: `/lt/${p}${u.search}`, status: 301, cookies: set };
    }
    // Angliškas adresas lietuvių rinkoje (vaidore.lt/candles/x) → /en/…
    if (def === "lt" && EN_ONLY.has(seg) && langs.includes("en")) return { redirect: `/en/${p}${u.search}`, status: 301, cookies: set };
    // v73: angliškas adresas lenkų rinkoje (vaidore.pl/candles/x) → /en/…
    if (def === "pl" && SEG.en.includes(seg) && !SEG.pl.includes(seg) && langs.includes("en")) return { redirect: `/en/${p}${u.search}`, status: 301, cookies: set };
  }
  // Pradžia: pirkėjo pasirinkta kalba (slapukas vaidore_lang) - gerbiama (robotams - ne)
  if (!p && !BOT.test(ua || "")) {
    const chosen = cookieOf(cookies, "vaidore_lang");
    if (chosen && chosen !== def && langs.includes(chosen)) return { redirect: `/${chosen}${u.search}`, status: 302, cookies: set, noStore: true };
  }
  const lang = pre || def;
  // Failas medyje: LT - šaknyje, EN - en/…, PL - pl/…; paskyros vidiniai adresai - vienas puslapis (programėlė)
  let file = lang === "lt" ? rest : rest ? `${lang}/${rest}` : lang;
  if (ACCOUNT[lang] && file.startsWith(`${ACCOUNT[lang]}/`)) file = ACCOUNT[lang];
  return { rewrite: `/_m/${market.code}${file ? `/${file}` : ""}`, market: market.code, lang, cookies: set };
}

export default function middleware(request) {
  const h = request.headers;
  const r = routeMarket({
    url: request.url,
    host: h.get("host"),
    cookies: h.get("cookie"),
    ua: h.get("user-agent"),
    country: h.get("x-vercel-ip-country"),
    method: request.method
  });
  if (!r) return;
  const headers = new Headers();
  for (const c of r.cookies || []) headers.append("Set-Cookie", c);
  if (r.redirect) {
    headers.set("Location", new URL(r.redirect, request.url).toString());
    if (r.noStore) headers.set("Cache-Control", "private, no-store");
    return new Response(null, { status: r.status || 302, headers });
  }
  if (r.rewrite) headers.set("x-middleware-rewrite", new URL(r.rewrite, request.url).toString());
  else headers.set("x-middleware-next", "1");
  return new Response(null, { headers });
}
