// v71: augimo įrankių testas be interneto: node tools/test-growth.mjs (npm test dalis)
// Serveris (supabase/functions/_shared/growth.js per shop.js): apmokėjimo papildymai pagal rinką ir sutikimą, Meta Conversions
// API, nebaigto apmokėjimo laiškas, kas valandą siunčiami prašymai parašyti atsiliepimą ir priminimai papildyti (po vieną
// kartą, atsisakiusiems - ne), atsisakymo nuoroda, sveikinimo kodas. Surinkimas (tools/growth-build.mjs): matavimo
// scenarijus <head> tik įjungus, prekių srautas Google / Meta.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHmac } from "node:crypto";
import { createShop } from "../supabase/functions/_shared/shop.js";
import { growthHead, feedXml } from "./growth-build.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cat = JSON.parse(fs.readFileSync(path.join(root, "src/data/catalog.json"), "utf8"));
const SBU = "https://sb.test";
const env = {
  SUPABASE_URL: SBU,
  SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_x" }),
  SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: "sb_publishable_x" }),
  STRIPE_SECRET_KEY: "sk_test_x",
  STRIPE_WEBHOOK_SECRET: "whsec_test",
  RESEND_API_KEY: "re_test",
  META_CAPI_TOKEN: "EAAtest",
  SITE_URL: "https://vaidore.com"
};
let failed = 0;
const check = (ok, msg) => {
  console.log(`${ok ? "✓" : "✗"} ${msg}`);
  if (!ok) failed++;
};

const DAY = 864e5;
const ago = d => new Date(Date.now() - d * DAY).toISOString();
const S = structuredClone(cat.settings);
const tools = { tags: { on: true }, capi: { on: true, test: "TEST1" }, recovery: { on: true }, reviewAsk: { on: true, days: 10 }, refill: { on: true, days: { zvakes: 45 } }, welcome: { on: true, promo: "w1", pct: 10 } };
S.growth = { markets: { eu: { tools, ids: { metaPixel: "1234567", ga4: "G-TEST123" } } } };
const db = {
  products: [...cat.products.map(p => ({ ...p, visible: true })), { id: "zv1", type: "zvakes", name: "KVAPNI ŽVAKĖ TEST", visible: true, stock: null, images: ["img/zv1.jpg"], sizes: [{ ml: 175, unit: "g", price: 14.99 }] }],
  orders: [
    { id: "o-rev", status: "shipped", email: "ona@example.com", lang: "lt", items: [{ id: "zv1", qty: 1 }], product_ids: ["zv1"], created_at: ago(14), shipped_at: ago(12), review_mail_at: null, refill_mail_at: ago(1) },
    { id: "o-new", status: "shipped", email: "jonas@example.com", lang: "lt", items: [{ id: "zv1", qty: 1 }], product_ids: ["zv1"], created_at: ago(5), shipped_at: ago(3), review_mail_at: null, refill_mail_at: null },
    { id: "o-ref", status: "delivered", email: "rita@example.com", lang: "en", items: [{ id: "zv1", qty: 2 }], product_ids: ["zv1"], created_at: ago(50), shipped_at: ago(48), review_mail_at: ago(30), refill_mail_at: null },
    { id: "o-opt", status: "delivered", email: "ne@example.com", lang: "lt", items: [{ id: "zv1", qty: 1 }], product_ids: ["zv1"], created_at: ago(50), shipped_at: ago(48), review_mail_at: ago(30), refill_mail_at: null }
  ],
  optout: [],
  newsletter: [{ id: "n1", email: "nauja@example.com", token: "11111111-2222-4333-8444-555555555555", lang: "lt", welcomed_at: null, unsubscribed_at: null }],
  promotions: [{ id: "w1", on: true, code: "SVEIKI10", kind: "percent", rule: { pct: 10 } }],
  runs: []
};
const calls = [];
const mails = () => calls.filter(c => c.url.includes("api.resend.com")).map(c => c.body);
const ok = data => new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
const q = u => decodeURIComponent(u);
// PostgREST filtrų imitacija (tik tai, ką naudoja growth.js)
function orderFilter(u) {
  const s = q(u);
  return o => {
    if (/status=in\.\(shipped,delivered\)/.test(s) && !["shipped", "delivered"].includes(o.status)) return false;
    if (/review_mail_at=is\.null/.test(s) && o.review_mail_at) return false;
    if (/refill_mail_at=is\.null/.test(s) && o.refill_mail_at) return false;
    const lt = [...s.matchAll(/(\w+)=lt\.([^&]+)/g)];
    const gt = [...s.matchAll(/(\w+)=gt\.([^&]+)/g)];
    const gte = [...s.matchAll(/(\w+)=gte\.([^&]+)/g)];
    if (lt.some(([, k, v]) => !(o[k] && o[k] < v))) return false;
    if (gt.some(([, k, v]) => !(o[k] && o[k] > v))) return false;
    if (gte.some(([, k, v]) => !(o[k] && o[k] >= v))) return false;
    const em = s.match(/email=ilike\.([^&]+)/)?.[1];
    if (em && o.email.toLowerCase() !== em.toLowerCase()) return false;
    return true;
  };
}
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  const method = init.method || "GET";
  const headers = init.headers || {};
  const isForm = typeof init.body === "string" && headers["Content-Type"] === "application/x-www-form-urlencoded";
  const body = isForm ? new URLSearchParams(init.body) : typeof init.body === "string" ? JSON.parse(init.body) : null;
  calls.push({ url: u, method, body, headers });
  if (u.startsWith(`${SBU}/rest/v1/products`)) return ok(db.products);
  if (u.startsWith(`${SBU}/rest/v1/settings`)) return ok([{ data: S }]);
  if (u.startsWith(`${SBU}/rest/v1/promotions`)) {
    const id = q(u).match(/id=eq\.([^&]+)/)?.[1];
    return ok(db.promotions.filter(p => (id ? p.id === id : p.on !== false && !p.code)));
  }
  if (u.startsWith(`${SBU}/rest/v1/mail_optout`)) {
    if (method === "POST") {
      if (!db.optout.includes(body.email)) db.optout.push(body.email);
      return new Response(null, { status: 201 });
    }
    const e = q(u).match(/email=eq\.([^&]+)/)?.[1];
    return ok(db.optout.filter(x => x === e).map(email => ({ email })));
  }
  if (u.startsWith(`${SBU}/rest/v1/newsletter`)) {
    const s = q(u);
    const e = s.match(/email=ilike\.([^&]+)/)?.[1]?.toLowerCase();
    const rows = db.newsletter.filter(n => !e || n.email === e);
    if (method === "PATCH") {
      rows.filter(n => !/unsubscribed_at=is\.null/.test(s) || !n.unsubscribed_at).forEach(n => Object.assign(n, body));
      return new Response(null, { status: 204 });
    }
    if (/unsubscribed_at=not\.is\.null/.test(s)) return ok(rows.filter(n => n.unsubscribed_at).map(n => ({ id: n.id })));
    return ok(rows);
  }
  if (u.startsWith(`${SBU}/rest/v1/growth_runs`)) {
    if (method === "POST") db.runs.push({ created_at: new Date().toISOString(), ...body });
    return method === "POST" ? new Response(null, { status: 201 }) : ok(db.runs.slice(-1));
  }
  if (u === `${SBU}/rest/v1/rpc/vd_record_order`) return ok(true);
  if (u === `${SBU}/rest/v1/rpc/is_admin`) return ok(headers.Authorization === "Bearer eyJ.admin");
  if (u.startsWith(`${SBU}/auth/v1/user`)) return headers.Authorization === "Bearer eyJ.admin" ? ok({ id: "a1", email: "admin@example.com" }) : new Response("{}", { status: 401 });
  if (u.startsWith(`${SBU}/rest/v1/orders`)) {
    const id = q(u).match(/[?&]id=eq\.([^&]+)/)?.[1];
    if (method === "PATCH") {
      Object.assign(db.orders.find(o => o.id === id) || {}, body);
      return new Response(null, { status: 204 });
    }
    if (/stripe_session=eq/.test(u)) return ok([{ id: "paid1", mailed: true }]);
    return ok(db.orders.filter(orderFilter(u)));
  }
  if (u === "https://api.stripe.com/v1/checkout/sessions" && method === "POST") return ok({ id: "cs_test_new", url: "https://checkout.stripe.com/x" });
  if (u.includes("/line_items")) return ok({ data: [{ description: "KVAPNI ŽVAKĖ TEST · 175 g", quantity: 1, amount_total: 1499 }] });
  if (u.startsWith("https://api.stripe.com/v1/checkout/sessions/")) return ok(globalThis.SESSION);
  if (u.includes("graph.facebook.com")) return ok({ events_received: 1 });
  if (u.includes("api.resend.com")) return ok({ id: "mail_1" });
  return new Response("{}", { status: 404 });
};
const shop = createShop(env);
const F = `${SBU}/functions/v1/shop`;
const req = (url, { method = "POST", body, token, headers = {} } = {}) =>
  new Request(url, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
const res = async r => ({ status: r.status, body: await r.json() });
const sessBody = () => calls.findLast(c => c.url.endsWith("/checkout/sessions") && c.method === "POST")?.body;

// ── Apmokėjimas ──
const item = { id: "zv1", ml: 175, qty: 1 };
await shop.checkout(req(`${F}/checkout`, { body: { items: [item], shipping: { method: "dpd" }, track: { consent: 1, fbp: "fb.1.1700000000.123", fbc: "fb.1.1700000000.abc" } } }));
let b = sessBody();
check(b.get("metadata[ad_consent]") === "1" && b.get("metadata[fbp]") === "fb.1.1700000000.123" && b.get("metadata[fbc]") === "fb.1.1700000000.abc", "checkout: su rinkodaros sutikimu - Meta naršyklės id sesijoje");
check(b.get("after_expiration[recovery][enabled]") === "true" && b.get("consent_collection[promotions]") === "auto", "checkout: nebaigto apmokėjimo atkūrimas ir sutikimo gauti pasiūlymus langelis");
await shop.checkout(req(`${F}/checkout`, { body: { items: [item], shipping: { method: "dpd" }, track: { consent: 0, fbp: "fb.1.x" } } }));
b = sessBody();
check(!b.has("metadata[fbp]") && !b.has("metadata[ad_consent]"), "checkout: be sutikimo - Meta id neperduodami");
tools.recovery.on = false;
await shop.checkout(req(`${F}/checkout`, { body: { items: [item], shipping: { method: "dpd" } } }));
b = sessBody();
check(!b.has("after_expiration[recovery][enabled]") && !b.has("consent_collection[promotions]"), "checkout: išjungus - Stripe sesija kaip anksčiau");
tools.recovery.on = true;
S.growth.markets.lt = { tools: {} };
// kita rinka (metadata.market) - savi nustatymai: įrankiai neįjungti
{
  const { createGrowth } = await import("../supabase/functions/_shared/growth.js");
  const g = createGrowth({ env, json: () => null });
  const params = {};
  const metadata = { market: "lt" };
  g.checkoutExtras({ S, body: { track: { consent: 1, fbp: "fb.1.z" } }, params, metadata });
  check(!metadata.fbp && !params.after_expiration, "checkout: kitai rinkai - tos rinkos nustatymai (neįjungta - nieko)");
}

// ── Stripe webhook: apmokėta → Meta Conversions API; nebaigta → laiškas ──
const sign = raw => {
  const t = Math.floor(Date.now() / 1000);
  return `t=${t},v1=${createHmac("sha256", env.STRIPE_WEBHOOK_SECRET).update(`${t}.${raw}`).digest("hex")}`;
};
const hook = async ev => {
  const raw = JSON.stringify(ev);
  return res(await shop.webhook(new Request(`${F}/stripe-webhook`, { method: "POST", headers: { "stripe-signature": sign(raw) }, body: raw })));
};
globalThis.SESSION = {
  id: "cs_test_paid1",
  payment_status: "paid",
  amount_total: 1499,
  currency: "eur",
  metadata: { lang: "lt", country: "LT", ad_consent: "1", fbp: "fb.1.1", fbc: "fb.1.2", ship_method: "dpd" },
  customer_details: { name: "Ona", email: "Ona@Example.com", phone: "+370 600 00000" },
  shipping_cost: { amount_total: 0 },
  total_details: { amount_tax: 0 },
  line_items: { data: [{ description: "KVAPNI ŽVAKĖ TEST · 175 g", quantity: 1, amount_total: 1499, price: { unit_amount: 1499, product: { metadata: { product_id: "zv1", ml: "175" } } } }] }
};
calls.length = 0;
await hook({ type: "checkout.session.completed", data: { object: { id: "cs_test_paid1" } } });
const capi = calls.find(c => c.url.includes("graph.facebook.com"));
const ev = capi?.body?.data?.[0];
check(
  !!capi && /\/1234567\/events\?access_token=EAAtest/.test(capi.url) && ev.event_name === "Purchase" && ev.event_id === "cs_test_paid1" && ev.custom_data.value === 14.99 && ev.custom_data.currency === "EUR" && capi.body.test_event_code === "TEST1",
  "apmokėta: Meta Conversions API „Purchase“ - event_id = Stripe sesija (Meta nesuskaičiuoja dukart), suma, valiuta"
);
check(/^[0-9a-f]{64}$/.test(ev?.user_data?.em?.[0] || "") && ev.user_data.fbp === "fb.1.1" && !JSON.stringify(ev).includes("ona@example.com"), "Meta: el. paštas - tik SHA-256 maiša, naršyklės id perduodami");
globalThis.SESSION.metadata.ad_consent = "";
calls.length = 0;
await hook({ type: "checkout.session.completed", data: { object: { id: "cs_test_paid1" } } });
check(!calls.some(c => c.url.includes("graph.facebook.com")), "apmokėta be rinkodaros sutikimo - Meta nesiunčiama");

const expired = { id: "cs_test_exp1", created: Math.floor(Date.now() / 1000) - 3600, metadata: { lang: "lt" }, customer_details: { email: "pirkejas@example.com" }, consent: { promotions: "opt_in" }, after_expiration: { recovery: { url: "https://buy.stripe.com/r/abc" } } };
calls.length = 0;
let r = await hook({ type: "checkout.session.expired", data: { object: expired } });
let m = mails()[0];
check(r.status === 200 && r.body.mailed === true && m?.to?.[0] === "pirkejas@example.com" && m.html.includes("https://buy.stripe.com/r/abc") && m.html.includes("KVAPNI ŽVAKĖ TEST") && /atsisakyti=m\./.test(m.html), "nebaigtas apmokėjimas: laiškas su prekėmis, atkūrimo nuoroda ir atsisakymu");
calls.length = 0;
r = await hook({ type: "checkout.session.expired", data: { object: { ...expired, consent: { promotions: "opt_out" } } } });
check(r.body.mailed === false && !mails().length, "nebaigtas apmokėjimas: be sutikimo gauti pasiūlymus - laiško nėra");
db.orders.push({ id: "o-later", status: "paid", email: "pirkejas@example.com", items: [], created_at: new Date().toISOString() });
calls.length = 0;
r = await hook({ type: "checkout.session.expired", data: { object: expired } });
check(r.body.mailed === false && r.body.bought === true, "nebaigtas apmokėjimas: vėliau nupirko - laiško nėra");
db.orders.pop();

// ── Kas valandą: atsiliepimai ir papildymas ──
const optLink = async email => {
  calls.length = 0;
  await hook({ type: "checkout.session.expired", data: { object: { ...expired, id: `cs_test_${email.length}`, customer_details: { email } } } });
  return decodeURIComponent(mails()[0].html.match(/atsisakyti=([^"&]+)/)[1]);
};
const tok = await optLink("ne@example.com");
r = await res(await shop.newsletter(req(`${F}/newsletter`, { body: { action: "unsubscribe", token: tok } })));
check(r.status === 200 && r.body.done && db.optout.includes("ne@example.com"), "atsisakymas: nuoroda iš laiško - el. paštas įrašytas į mail_optout");
r = await res(await shop.newsletter(req(`${F}/newsletter`, { body: { action: "unsubscribe", token: tok.replace(/.$/, c => (c === "A" ? "B" : "A")) } })));
check(r.status === 400, "atsisakymas: suklastotas parašas - atmetama");

calls.length = 0;
r = await res(await shop.cron(req(`${F}/cron`, { body: {} })));
const sent = mails();
const rev = sent.find(x => x.to[0] === "ona@example.com");
const ref = sent.find(x => x.to[0] === "rita@example.com");
check(r.status === 200 && r.body.review === 1 && !!rev && rev.html.includes("zvakes/zv1?atsiliepimas=1") && !sent.some(x => x.to[0] === "jonas@example.com"), "cron: prašymas parašyti atsiliepimą - po 10 d. nuo išsiuntimo (anksčiau - ne), nuoroda atveria formą");
check(r.body.refill === 1 && !!ref && /Time to refill/.test(ref.subject) && ref.html.includes("en/candles/zv1"), "cron: priminimas papildyti - po 45 d. žvakei, pirkėjo kalba");
check(!sent.some(x => x.to[0] === "ne@example.com"), "cron: atsisakiusiam - nesiunčiama");
check(db.orders.find(o => o.id === "o-rev").review_mail_at && db.orders.find(o => o.id === "o-ref").refill_mail_at, "cron: pažymėta - antrą kartą nesiųs");
calls.length = 0;
r = await res(await shop.cron(req(`${F}/cron`, { body: {} })));
check(r.body.review === 0 && r.body.refill === 0 && !mails().length, "cron: pakartojus - laiškų nebėra (po vieną užsakymui)");
env.CRON_SECRET = "slaptas";
const shop2 = createShop(env);
r = await res(await shop2.cron(req(`${F}/cron`, { body: {} })));
check(r.status === 403, "cron: nustačius CRON_SECRET - be rakto atmetama");
r = await res(await shop2.cron(req(`${F}/cron`, { body: {}, headers: { "x-cron-key": "slaptas" } })));
check(r.status === 200, "cron: su raktu - vykdoma");
delete env.CRON_SECRET;

// ── Sveikinimo kodas naujienlaiškyje ──
calls.length = 0;
await shop.newsletter(req(`${F}/newsletter`, { body: { action: "welcome", email: "nauja@example.com" } }));
check(/SVEIKI10/.test(mails()[0]?.html || "") && /10 % nuolaida/.test(mails()[0].html), "naujienlaiškis: sveikinimo laiške - kodas iš nuolaidų lentelės");

// ── Administravimas: būsena (be paslapčių reikšmių) ──
r = await res(await shop.admin(req(`${F}/admin`, { token: "eyJ.admin", body: { action: "growth-status" } })));
check(r.status === 200 && r.body.resend === true && r.body.capi === true && !JSON.stringify(r.body).includes("EAAtest") && !!r.body.cron, "administravimas: paslapčių buvimas ir paskutinis paleidimas, be reikšmių");

// ── Surinkimas ──
const off = { growth: { markets: { eu: { tools: { tags: { on: false } }, ids: { ga4: "G-X1" } } } } };
check(growthHead(off, "lt", { built: 1 }) === "" && growthHead({}, "lt") === "", "surinkimas: matavimas išjungtas - puslapyje nieko");
const head = growthHead({ currency: "eur", growth: { markets: { eu: { tools: { tags: { on: true, consent: "advanced" } }, ids: { ga4: "G-X1</script>" } } } } }, "en", { built: 7 });
check(/window\.VD_GROWTH=\{.*"consent":"advanced".*"lang":"en"|window\.VD_GROWTH=\{.*"lang":"en".*"consent":"advanced"/.test(head) && /src="growth\.js\?v=7"/.test(head) && head.includes("G-X1\\u003c/script>") && !/G-X1<\/script>/.test(head), "surinkimas: įjungus - nustatymai ir growth.js (be „</script>“ įterpimo)");
const prods = [
  { id: "a", type: "zvakes", name: "Kvapni žvakė A", desc: "Aprašymas.", inspired: "Dior - J'adore", images: ["img/a.jpg"], sizes: [{ ml: 175, unit: "g", price: 12.99, was: 15.99 }] },
  { id: "b", type: "aliejai", name: "Aliejus B", desc: "B.", images: ["img/b.jpg", "img/b2.jpg"], stock: 0, sizes: [{ ml: 10, price: 5 }, { ml: 30, price: 9 }] },
  { id: "c", type: "zvakes", name: "Be nuotraukos", images: [], sizes: [{ ml: 1, price: 1 }] }
];
const fx = brands =>
  feedXml({ S: { currency: "eur", shop: "Vaidore", growth: { markets: { eu: { tools: { feed: { on: true, brands } } } } } }, lang: "lt", products: prods, site: "https://vaidore.com", title: "t", url: p => `https://vaidore.com/x/${p.id}`, typeName: t => t, sizeTxt: s => `${s.ml} ${s.unit || "ml"}` });
const f0 = fx(false);
check(
  f0.n === 3 && f0.xml.includes("<g:price>15.99 EUR</g:price><g:sale_price>12.99 EUR</g:sale_price>") && f0.xml.includes("<g:id>b-30</g:id><g:item_group_id>b</g:item_group_id>") && f0.xml.includes("<g:availability>out_of_stock</g:availability>") && !f0.xml.includes("Be nuotraukos"),
  "prekių srautas: kiekviena talpa - prekė, akcija (sale_price), likutis, be nuotraukos - praleidžiama"
);
check(!f0.xml.includes("Dior") && fx(true).xml.includes("Įkvėpta kvapo Dior - J&apos;adore"), "prekių srautas: originalų pavadinimai - tik įjungus");
check(f0.xml.includes("<g:google_product_category>Home &amp; Garden &gt; Decor &gt; Home Fragrances &gt; Candles</g:google_product_category>"), "prekių srautas: Google kategorija pagal tipą");

console.log(failed ? `\n✗ Nepavyko: ${failed}` : "\nAugimo įrankių testai praėjo");
process.exit(failed ? 1 : 0);
