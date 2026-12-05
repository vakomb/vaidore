// Serverio logikos testas be interneto: node tools/test-api.mjs
// Testuojamas supabase/functions/_shared/shop.js (tas pats kodas veikia Supabase Edge Function „shop“).
// Imituojami: Supabase REST / Auth, Stripe, Resend (globalThis.fetch). Tikrinama: kainos ir likučiai tik iš duomenų bazės,
// atradimų rinkinys, paštomatas, dovanų pakavimas, mėginukų suma, prisijungusio pirkėjo susiejimas, grįžimo adresas,
// užsakymo įrašymas (vieną kartą), nuolaidos kodas, webhook parašas ir laiškai, administratoriaus teisės ir veiksmai, paskyros ištrynimas.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createShop, verifySignature, EN_PATHS, PL_PATHS, pubPath, tx } from "../supabase/functions/_shared/shop.js";
import { normPromo, priceCart, promoLive, promoCode } from "../supabase/functions/_shared/promo.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cat = JSON.parse(fs.readFileSync(path.join(root, "src/data/catalog.json"), "utf8"));
const S = cat.settings;
const D = S.discovery;
const SBU = "https://sb.test";
const env = {
  SUPABASE_URL: SBU,
  SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_x" }),
  SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: "sb_publishable_x" }),
  STRIPE_SECRET_KEY: "sk_test_x",
  STRIPE_WEBHOOK_SECRET: "whsec_test",
  RESEND_API_KEY: "re_test",
  SITE_URL: "https://vaidore.com"
};

let failed = 0;
const check = (ok, msg) => {
  console.log(`${ok ? "✓" : "✗"} ${msg}`);
  if (!ok) failed++;
};

// ── Imituota duomenų bazė ──
const db = {
  products: [
    ...cat.products.map(p => ({ ...p, description: p.desc, visible: true })),
    // v33i: ne kvepalai (be alkoholio) - LP Express būdams
    { id: "zv-test", type: "zvakes", name: "ŽVAKĖ", visible: true, stock: null, sizes: [{ ml: 200, unit: "g", price: 15.9 }] }
  ],
  profiles: [{ id: "u1", email: "ona@example.com", name: "Ona Onaitė", phone: "+37060000000", address: { name: "Ona", line1: "Gedimino pr. 1", city: "Vilnius", postal: "01103", country: "LT" }, stripe_customer: null }],
  orders: [],
  promotions: [],
  restock: [{ id: "r1", product_id: "arven", email: "laukia@example.com", notified: false }],
  reviews: [],
  review_private: []
};
const users = { "eyJ.user": { id: "u1", email: "ona@example.com" }, "eyJ.admin": { id: "a1", email: "vakomb@gmail.com" } };
const calls = [];
const storage = [];
const promos = new Map();
const session = {
  id: "cs_test_a1B2c3D4e5F6g7H8",
  payment_status: "paid",
  amount_total: 15540,
  payment_intent: "pi_1",
  metadata: { sample_credit_cents: "1980", ship_method: "omniva", locker: "55512 · Kauno paštomatas", gift: "taip", gift_note: "Su gimtadieniu", user_id: "u1" },
  customer_details: { name: "Ona", email: "ona@example.com", phone: "+37060000000" },
  shipping_cost: { amount_total: 0 },
  total_details: { amount_tax: 0 },
  line_items: {
    data: [
      { description: "Vaidore Safrane · 100 ml", quantity: 1, amount_total: 12900, price: { unit_amount: 12900, product: { metadata: { product_id: "safrane", ml: "100" } } } },
      { description: "Vaidore Atradimų rinkinys", quantity: 1, amount_total: 1490, price: { unit_amount: 1490, product: { metadata: { product_id: D.id, picks: "vanor,arven,safrane,noirelle,bellara" } } } },
      { description: "Dovanų pakavimas", quantity: 1, amount_total: 250, price: { unit_amount: 250, product: { metadata: {} } } }
    ]
  }
};
const ok = data => new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  const method = init.method || "GET";
  const headers = init.headers || {};
  const isForm = typeof init.body === "string" && headers["Content-Type"] === "application/x-www-form-urlencoded";
  const body = isForm ? new URLSearchParams(init.body) : typeof init.body === "string" ? JSON.parse(init.body) : null;
  calls.push({ url: u, method, body, headers, raw: init.body });
  // Supabase
  if (u.startsWith(`${SBU}/auth/v1/user`)) {
    const user = users[(headers.Authorization || "").replace("Bearer ", "")];
    return user ? ok(user) : new Response("{}", { status: 401 });
  }
  if (u.startsWith(`${SBU}/auth/v1/admin/users/`) && method === "DELETE") return ok({});
  if (u === `${SBU}/rest/v1/rpc/is_admin`) return ok(headers.Authorization === "Bearer eyJ.admin");
  if (u.startsWith(`${SBU}/rest/v1/products`)) {
    const id = u.match(/id=eq\.([^&]+)/)?.[1];
    return ok(id ? db.products.filter(p => p.id === decodeURIComponent(id)) : db.products);
  }
  if (u.startsWith(`${SBU}/rest/v1/settings`)) return ok([{ data: S }]);
  if (u.startsWith(`${SBU}/rest/v1/promotions`)) return ok(db.promotions.filter(p => p.on !== false));
  if (u === `${SBU}/rest/v1/rpc/vd_promo_used`) return ok(null);
  if (u.startsWith(`${SBU}/rest/v1/profiles`)) {
    if (method === "PATCH") {
      Object.assign(db.profiles[0], body);
      return new Response(null, { status: 204 });
    }
    return ok(db.profiles);
  }
  if (u === `${SBU}/rest/v1/rpc/vd_record_order`) {
    const exists = db.orders.some(o => o.stripe_session === body.o.stripe_session);
    if (!exists) db.orders.push({ id: "o1", status: "paid", ...body.o });
    return ok(!exists);
  }
  if (u === `${SBU}/rest/v1/rpc/vd_refund_order`) {
    db.orders[0].status = "refunded";
    return ok(true);
  }
  // v57: atsiliepimai - užsakymo paieška (patvirtintas pirkėjas), įrašai, privatūs duomenys (riba pagal IP)
  if (u.startsWith(`${SBU}/rest/v1/orders?select=id&status=in.`)) {
    const q = decodeURIComponent(u);
    const pid = q.match(/product_ids=cs\.\{"([^"]+)"\}/)?.[1];
    const conds = (q.match(/or=\((.*)\)/)?.[1] || "").split(",");
    const hit = o =>
      conds.some(c => {
        const [k, , ...v] = c.split(".");
        const val = v.join(".").replace(/\\(.)/g, "$1");
        return k === "user_id" ? o.user_id === val : k === "email" ? String(o.email).toLowerCase() === val : false;
      });
    return ok(db.orders.filter(o => ["paid", "packed", "shipped", "delivered"].includes(o.status) && (o.product_ids || []).includes(pid) && hit(o)).map(o => ({ id: o.id })));
  }
  if (u.startsWith(`${SBU}/storage/v1/object/reviews`)) {
    storage.push({ method, url: u, type: headers["Content-Type"], body: init.body });
    return ok(method === "DELETE" ? [] : { Key: u.split("/object/")[1] });
  }
  if (u.startsWith(`${SBU}/rest/v1/reviews`)) {
    const rid = u.match(/[?&]id=eq\.([^&]+)/)?.[1];
    if (rid) {
      const row = db.reviews.find(r => r.id === decodeURIComponent(rid));
      if (method === "PATCH") {
        Object.assign(row, body);
        return new Response(null, { status: 204 });
      }
      if (method === "DELETE") {
        db.reviews = db.reviews.filter(r => r !== row);
        return new Response(null, { status: 204 });
      }
      return ok(row ? [row] : []);
    }
    if (method === "POST") {
      const row = { id: `rv${db.reviews.length + 1}`, created_at: new Date().toISOString(), ...body };
      db.reviews.push(row);
      return ok([row]);
    }
    const q = decodeURIComponent(u);
    const text = q.match(/text=eq\.(.*?)&limit/s)?.[1];
    const pid = q.match(/product_id=eq\.([^&]+)/)?.[1];
    return ok(db.reviews.filter(r => r.product_id === pid && r.text === text).map(r => ({ id: r.id })));
  }
  if (u.startsWith(`${SBU}/rest/v1/review_private`)) {
    if (method === "POST") {
      db.review_private.push({ created_at: new Date().toISOString(), ...body });
      return new Response(null, { status: 201 });
    }
    const ip = u.match(/ip_hash=eq\.([^&]+)/)?.[1];
    return ok(db.review_private.filter(x => x.ip_hash === ip).map(x => ({ review_id: x.review_id })));
  }
  if (u.startsWith(`${SBU}/rest/v1/orders`)) {
    if (method === "PATCH") {
      Object.assign(db.orders[0], body);
      return new Response(null, { status: 204 });
    }
    return ok(db.orders.map(o => ({ mailed: false, ...o })));
  }
  if (u.startsWith(`${SBU}/rest/v1/restock_requests`)) {
    if (method === "PATCH") {
      Object.assign(db.restock[0], body);
      return new Response(null, { status: 204 });
    }
    return ok(db.restock.filter(r => !r.notified));
  }
  // Stripe
  if (u === "https://api.stripe.com/v1/checkout/sessions" && method === "POST") {
    // v67: ištrintas / kito režimo Stripe pirkėjas - Stripe atmeta sesiją
    if (body.get("customer") === "cus_gone") return new Response(JSON.stringify({ error: { code: "resource_missing", param: "customer", message: "No such customer: 'cus_gone'" } }), { status: 400 });
    // v41: parduotuvės apmokėjimas (ui_mode elements) - client_secret; stripeElementsFail - imituojama Stripe klaida
    if (body.get("ui_mode") === "elements") {
      if (globalThis.stripeElementsFail) return new Response(JSON.stringify({ error: { message: "bad param" } }), { status: 400 });
      return ok({ id: "cs_test_el", client_secret: "cs_test_el_secret_x" });
    }
    return ok({ id: "cs_test_new", url: "https://checkout.stripe.com/x" });
  }
  if (u.startsWith("https://api.stripe.com/v1/checkout/sessions/")) return ok(session);
  if (u === "https://api.stripe.com/v1/customers") return ok({ id: "cus_1" });
  if (u.startsWith("https://api.stripe.com/v1/customers/")) {
    if (u.endsWith("/cus_test_old")) return new Response(JSON.stringify({ error: { code: "resource_missing", param: "id", message: "No such customer: 'cus_test_old'" } }), { status: 404 });
    return ok({ id: "cus_1" });
  }
  if (u.includes("/promotion_codes?code=")) {
    const code = decodeURIComponent(u.split("code=")[1].split("&")[0]);
    return ok({ data: promos.has(code) ? [promos.get(code)] : [] });
  }
  if (u.endsWith("/coupons")) return ok({ id: "co_1" });
  if (u.endsWith("/promotion_codes")) {
    promos.set(body.get("code"), { code: body.get("code"), expires_at: Number(body.get("expires_at")) });
    return ok({ id: "promo_1" });
  }
  if (u.endsWith("/refunds")) return ok({ id: "re_1" });
  if (u.includes("api.resend.com")) {
    if (globalThis.resendDomainFail) return new Response(JSON.stringify({ statusCode: 403, message: "The vaidore.com domain is not verified" }), { status: 403 });
    if (/gmail\.com/.test(body?.from || "")) return new Response(JSON.stringify({ statusCode: 403, message: "This API key is not authorized to send emails from gmail.com" }), { status: 403 });
    return ok({ id: "mail_1" });
  }
  return new Response("{}", { status: 404 });
};
const shop = createShop(env);
const req = (url, { method = "POST", body, token, headers = {} } = {}) =>
  new Request(url, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body)
  });
const F = "https://sb.test/functions/v1/shop";
const res = async r => ({ status: r.status, body: await r.json() });

// ── checkout ──
let r = await res(await shop.checkout(req(`${F}/checkout`, { body: { items: [{ id: "vanor", ml: 77, qty: 1 }] } })));
check(r.status === 400, "checkout: neegzistuojantis tūris → 400");
r = await res(await shop.checkout(req(`${F}/checkout`, { body: { items: [{ id: D.id, qty: 1, picks: ["vanor", "vanor", "arven", "noirelle", "bellara"] }] } })));
check(r.status === 400, "checkout: rinkinys su pasikartojančiu kvapu → 400");
db.products.find(p => p.id === "arven").stock = 0;
r = await res(await shop.checkout(req(`${F}/checkout`, { body: { items: [{ id: "arven", ml: 33, qty: 1 }] } })));
check(r.status === 409 && /išparduotas/.test(r.body.error), "checkout: stock 0 → 409 „išparduotas“");
r = await res(await shop.checkout(req(`${F}/checkout`, { body: { items: [{ id: D.id, qty: 1, picks: ["vanor", "arven", "safrane", "noirelle", "bellara"] }] } })));
check(r.status === 409, "checkout: rinkinys su išparduotu kvapu → 409");
db.products.find(p => p.id === "arven").stock = 2;
r = await res(await shop.checkout(req(`${F}/checkout`, { body: { items: [{ id: "arven", ml: 33, qty: 3 }] } })));
check(r.status === 409 && /liko tik 2/.test(r.body.error), "checkout: daugiau nei likutis → 409 „liko tik 2“");
db.products.find(p => p.id === "arven").stock = null;
db.products.find(p => p.id === "bellara").visible = false;
r = await res(await shop.checkout(req(`${F}/checkout`, { body: { items: [{ id: "bellara", ml: 33, qty: 1 }] } })));
check(r.status === 400, "checkout: paslėptas kvapas - nepirktinas");
db.products.find(p => p.id === "bellara").visible = true;

calls.length = 0;
r = await res(
  await shop.checkout(
    req(`${F}/checkout`, {
      body: {
        items: [
          { id: "safrane", ml: 100, qty: 1, price: 0.01 },
          { id: "vanor", ml: 2, qty: 1 },
          { id: D.id, qty: 1, picks: ["vanor", "arven", "safrane", "noirelle", "bellara"] }
        ],
        shipping: { method: "omniva", phone: "+37061234567", locker: { zip: "55512", name: "Kauno EXPRESS MARKET Donelaičio paštomatas", addr: "K. Donelaičio g. 44A", city: "Kauno m.", cc: "LT" } },
        gift: { on: true, note: "Su gimtadieniu!\n<b>" },
        site: "https://vakomb.github.io/vaidore"
      }
    })
  )
);
const b = calls.find(c => c.url.endsWith("/checkout/sessions"))?.body;
check(r.status === 200 && r.body.url, "checkout: sesija sukurta");
const c100 = String(Math.round(cat.products.find(p => p.id === "safrane").sizes.find(s => s.ml === 100).price * 100));
check(b.get("line_items[0][price_data][unit_amount]") === c100, `checkout: kaina iš duomenų bazės (${c100}), ne iš naršyklės`);
check(b.get("line_items[2][price_data][unit_amount]") === String(Math.round(D.price * 100)) && /Vanor, Arven/.test(b.get("line_items[2][price_data][product_data][description]")), "checkout: rinkinys - fiksuota kaina ir kvapai");
check(b.get("line_items[3][price_data][product_data][name]") === "Dovanų pakavimas", "checkout: dovanų pakavimo eilutė");
check(b.get("metadata[gift_note]") === "Su gimtadieniu! <b>", "checkout: rašteliukas metaduomenyse (be eilučių lūžių)");
check(b.get("metadata[sample_credit_cents]") === String(Math.round(cat.products.find(p => p.id === "vanor").sample * 100) + Math.round(D.price * 100)), "checkout: mėginukų suma kodui");
check(!b.has("shipping_address_collection[allowed_countries][0]") && /55512/.test(b.get("metadata[locker]")), "checkout: paštomatas - adreso neklausiama");
check(b.get("phone_number_collection[enabled]") === "false" && b.get("metadata[phone]") === "+37061234567", "v43b checkout: paštomatas su telefonu iš krepšelio - Stripe telefono nebeklausia (nesidubliuoja „Kontaktinė informacija“)");
check(b.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]") === "0" && !b.has("shipping_options[1][shipping_rate_data][type]"), "checkout: tik pasirinktas būdas, nemokamai nuo 60 €");
check(b.get("success_url") === "https://vakomb.github.io/vaidore/aciu?s={CHECKOUT_SESSION_ID}", "checkout: grįžimas į tą pačią svetainę (GitHub Pages)");
check(!b.has("customer") && !b.has("metadata[user_id]"), "checkout: svečias - be paskyros");
// v39: apmokėjimo lango galiojimas, sąlygos, PVM kodas, mokėjimo aprašymas; Stripe Tax / sąskaitos - tik įjungus
const exp = Number(b.get("expires_at")) - Math.floor(Date.now() / 1000);
check(exp > 30 * 60 && exp <= 36 * 60, "v39 checkout: apmokėjimo langas galioja 35 min. (likučiai neperparduodami)");
check(/\[pirkimo sąlygomis\]\(https:\/\/vakomb\.github\.io\/vaidore\/salygos\)/.test(b.get("custom_text[after_submit][message]")) && !b.has("consent_collection[terms_of_service]"), "v39 checkout: po mygtuku - nuoroda į pirkimo sąlygas");
check(/\[privatumo politika\]\(https:\/\/vakomb\.github\.io\/vaidore\/privatumas\)/.test(b.get("custom_text[after_submit][message]")) && b.get("allow_promotion_codes") === "false" && ![...b.keys()].some(k => /\[images\]/.test(k)) && !/^Vaidore /.test(b.get("line_items[0][price_data][product_data][name]")), "v39c / v43 checkout: privatumo nuoroda, BE nuotraukų, be Stripe kodo lauko ir be „Vaidore“ priešdėlio");
check(/^Saugus apmokėjimas • Išsiuntimas per \d+(-\d+)? d\. d\.$/.test(b.get("custom_text[submit][message]") || ""), "v43 checkout: virš „Mokėti“ - pasitikėjimo žinutė");
check(b.get("tax_id_collection[enabled]") === "true" && !b.has("automatic_tax[enabled]") && !b.has("invoice_creation[enabled]") && !b.has("line_items[0][price_data][tax_behavior]"), "v39 checkout: įmonės PVM kodo laukas; Stripe Tax ir sąskaitos - išjungta (numatyta)");
check(b.get("submit_type") === "pay" && /užsakymas internetu/.test(b.get("payment_intent_data[description]")) && /^\*\*\[Keisti pristatymo būdą\]\(https:\/\/vakomb.github.io\/vaidore\/krepselis\)\*\*  \nApmokėdami/.test(b.get("custom_text[after_submit][message]")) && b.get("shipping_options[0][shipping_rate_data][display_name]") === "Omniva paštomatas · Kauno EXPRESS MARKET Donelaičio paštomatas" && !b.has("custom_fields[0][key]") && !b.has("name_collection[individual][enabled]"), "v42b checkout: būdas ir paštomatas, be papildomų laukų (Apple Pay lieka mygtukais)");

calls.length = 0;
await shop.checkout(req(`${F}/checkout`, { body: { items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "dpd" }, site: "https://piktas.example" } }));
let cb = calls.find(c => c.url.endsWith("/checkout/sessions"))?.body;
check(cb.get("shipping_address_collection[allowed_countries][0]") === "LT" && cb.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]") === "499", "checkout: kurjeris - adresas, 4,99 €");
check(cb.get("success_url").startsWith("https://vaidore.com/aciu"), "checkout: svetimas grįžimo adresas - nenaudojamas");
check(!cb.has("metadata[sample_credit_cents]"), "checkout: be mėginukų - kodo nėra");

calls.length = 0;
await shop.checkout(req(`${F}/checkout`, { token: "eyJ.user", body: { items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "dpd" } } }));
cb = calls.find(c => c.url.endsWith("/checkout/sessions"))?.body;
check(cb.get("metadata[user_id]") === "u1" && cb.get("customer") === "cus_1" && db.profiles[0].stripe_customer === "cus_1", "checkout: prisijungęs - susieta su paskyra, Stripe klientas sukurtas ir išsaugotas");
check(calls.find(c => c.url === "https://api.stripe.com/v1/customers")?.body.get("shipping[address][line1]") === "Gedimino pr. 1", "checkout: išsaugotas adresas perduodamas Stripe");
check(cb.get("customer_update[shipping]") === "auto" && cb.get("customer_update[address]") === "auto", "v39 checkout: prisijungęs, kurjeris - Stripe atnaujina pristatymo ir mokėtojo adresą");
calls.length = 0;
await shop.checkout(req(`${F}/checkout`, { token: "eyJ.user", body: { items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "omniva", locker: { zip: "55512", name: "Kauno paštomatas" } } } }));
cb = calls.find(c => c.url.endsWith("/checkout/sessions"))?.body;
check(cb.get("customer") === "cus_1" && !cb.has("customer_update[shipping]") && !cb.has("shipping_address_collection[allowed_countries][0]"), "v39 checkout: prisijungęs + paštomatas - be customer_update[shipping] (Stripe jo neleidžia be adreso)");
// v39b: įsimintas pirkėjas iš kitos Stripe paskyros (test → live) - sukuriamas naujas, apmokėjimas nelūžta
db.profiles[0].stripe_customer = "cus_test_old";
calls.length = 0;
let rs = await shop.checkout(req(`${F}/checkout`, { token: "eyJ.user", body: { items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "dpd" } } }));
cb = calls.find(c => c.url.endsWith("/checkout/sessions"))?.body;
check(rs.status === 200 && cb.get("customer") === "cus_1" && db.profiles[0].stripe_customer === "cus_1" && /cus_test_old/.test(calls.find(c => c.url === "https://api.stripe.com/v1/customers")?.headers["Idempotency-Key"] || ""), "v39b checkout: pasenęs Stripe pirkėjas - sukuriamas naujas ir išsaugomas");
// v67: greitis - pirkėjas be išsaugoto adreso: įsimintas Stripe klientas naudojamas iškart (be papildomo Stripe užklausimo);
// pasenęs (Stripe atmeta sesiją) - sukuriamas naujas, išsaugomas ir sesija sukuriama iš naujo
{
  const addr = db.profiles[0].address;
  db.profiles[0].address = null;
  db.profiles[0].stripe_customer = "cus_1";
  calls.length = 0;
  rs = await shop.checkout(req(`${F}/checkout`, { token: "eyJ.user", body: { items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "omniva", locker: { zip: "55512", name: "Kauno paštomatas" } } } }));
  const sess = calls.filter(c => c.url.endsWith("/checkout/sessions"));
  check(rs.status === 200 && sess.length === 1 && sess[0].body.get("customer") === "cus_1" && !calls.some(c => c.url.startsWith("https://api.stripe.com/v1/customers")), "v67 checkout: įsimintas Stripe klientas be adreso - iškart sesija, be papildomų Stripe užklausimų");
  db.profiles[0].stripe_customer = "cus_gone";
  calls.length = 0;
  rs = await shop.checkout(req(`${F}/checkout`, { token: "eyJ.user", body: { items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "omniva", locker: { zip: "55512", name: "Kauno paštomatas" } } } }));
  const s2 = calls.filter(c => c.url.endsWith("/checkout/sessions"));
  check(rs.status === 200 && s2.length === 2 && s2[1].body.get("customer") === "cus_1" && db.profiles[0].stripe_customer === "cus_1", "v67 checkout: pasenęs Stripe klientas - sukuriamas naujas, apmokėjimas nelūžta");
  db.profiles[0].address = addr;
}
// v39c: dovanų pakavimas išjungtas administravime (settings.gift.on: false) - eilutės nėra, net jei naršyklė jį siunčia
{
  const was = S.gift;
  S.gift = { ...(was || {}), on: false };
  calls.length = 0;
  await shop.checkout(req(`${F}/checkout`, { body: { items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "dpd" }, gift: { on: true, note: "x" } } }));
  const gb = calls.find(c => c.url.endsWith("/checkout/sessions"))?.body;
  check(gb && ![...gb.entries()].some(([k, v]) => /product_data\]\[name\]$/.test(k) && v === "Dovanų pakavimas") && !gb.get("metadata[gift]"), "v39c checkout: dovanų pakavimas išjungtas - neapmokestinamas");
  S.gift = was;
}
// Stripe Tax, sąskaita faktūra, privalomas sutikimas (settings.payments)
S.payments = { autoTax: true, invoice: true, terms: true, taxId: false };
S.company = { ...S.company, name: "Vako Group, MB", code: "123456789" };
calls.length = 0;
await shop.checkout(req(`${F}/checkout`, { body: { lang: "en", items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "omniva", locker: { zip: "55512", name: "Kauno paštomatas" } } } }));
cb = calls.find(c => c.url.endsWith("/checkout/sessions"))?.body;
check(
  cb.get("automatic_tax[enabled]") === "true" && cb.get("line_items[0][price_data][tax_behavior]") === "inclusive" && cb.get("billing_address_collection") === "required" && !cb.has("tax_id_collection[enabled]"),
  "v39 Stripe Tax: kainos su PVM (inclusive), paštomatui - mokėtojo adresas privalomas"
);
check(cb.get("invoice_creation[enabled]") === "true" && /Vako Group, MB · Company no. 123456789/.test(cb.get("invoice_creation[invoice_data][footer]")), "v39 sąskaita faktūra: įjungta, poraštėje - rekvizitai pirkėjo kalba (be šablonų)");
check(cb.get("consent_collection[terms_of_service]") === "required" && /\(https:\/\/vaidore\.com\/en\/terms\)/.test(cb.get("custom_text[terms_of_service_acceptance][message]")), "v39 sutikimas: privalomas langelis, nuoroda į en/terms");
check(/\(https:\/\/vaidore\.com\/en\/privacy\)/.test(cb.get("custom_text[terms_of_service_acceptance][message]")), "v39c sutikimas EN: privatumo nuoroda - en/privacy");
check(/^Secure payment • Ships in \d+(-\d+)? business days$/.test(cb.get("custom_text[submit][message]") || "") && ![...cb.keys()].some(k => /\[images\]/.test(k)), "v43 EN: pasitikėjimo žinutė angliškai, be nuotraukų");
delete S.payments;

// ── v41: apmokėjimas parduotuvėje (Stripe Elements su Checkout Sessions) ──
{
  calls.length = 0;
  let er = await res(await shop.checkout(req(`${F}/checkout`, { body: { ui: "elements", items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "dpd" } } })));
  check(er.body.url && !er.body.client_secret, "v41: be viešo Stripe rakto - įprastas Stripe puslapis");
  S.payments = { publishableKey: "pk_test_abc123" };
  calls.length = 0;
  er = await res(await shop.checkout(req(`${F}/checkout`, { body: { ui: "elements", items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "omniva", locker: { zip: "55512", name: "Kauno paštomatas" } } } })));
  const ec = calls.find(c => c.url.endsWith("/checkout/sessions"));
  const eb = ec?.body;
  check(
    er.status === 200 && er.body.ui === "elements" && er.body.client_secret === "cs_test_el_secret_x" && er.body.pk === "pk_test_abc123" && er.body.locker === true,
    "v41: parduotuvės apmokėjimas - client_secret ir viešas raktas"
  );
  check(
    eb.get("ui_mode") === "elements" && eb.get("return_url") === "https://vaidore.com/aciu?s={CHECKOUT_SESSION_ID}" && !eb.has("success_url") && !eb.has("cancel_url") && !eb.has("submit_type") && !eb.has("custom_text[after_submit][message]") && /endive/.test(ec.headers["Stripe-Version"]),
    "v41: ui_mode elements, return_url, nauja API versija, be Stripe puslapio laukų"
  );
  check(eb.get("name_collection[individual][enabled]") === "true" && eb.get("name_collection[individual][optional]") === "false" && /Kauno paštomatas/.test(eb.get("shipping_options[0][shipping_rate_data][display_name]")), "v41: paštomatui - gavėjo vardas privalomas, paštomatas siuntimo būde");
  calls.length = 0;
  await shop.checkout(req(`${F}/checkout`, { body: { ui: "elements", items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "dpd" } } }));
  const kb = calls.find(c => c.url.endsWith("/checkout/sessions"))?.body;
  check(kb.get("shipping_address_collection[allowed_countries][0]") === "LT" && !kb.has("name_collection[individual][enabled]"), "v41: kurjeriui - adresas (vardas iš adreso)");
  // v41c: Apple Pay / Google Pay mygtukai (express) - „Pirkti dabar“ prekės puslapyje ir krepšeliuose
  calls.length = 0;
  er = await res(await shop.checkout(req(`${F}/checkout`, { body: { express: "product", items: [{ id: "arven", ml: 33, qty: 2 }], shipping: { country: "LT", method: "omniva" } } })));
  const xb = calls.find(c => c.url.endsWith("/checkout/sessions"))?.body;
  check(er.status === 200 && er.body.ui === "elements" && er.body.client_secret && er.body.pk === "pk_test_abc123", "v41c express: sesija parduotuvėje (client_secret, viešas raktas)");
  check(
    xb.get("ui_mode") === "elements" && xb.get("return_url") === "https://vaidore.com/aciu?s={CHECKOUT_SESSION_ID}&k=1" && xb.get("line_items[0][quantity]") === "2",
    "v41c express: „Pirkti dabar“ - tik ši prekė, krepšelis po apmokėjimo lieka (k=1)"
  );
  check(
    xb.get("shipping_address_collection[allowed_countries][0]") === "LT" && !xb.has("name_collection[individual][enabled]") && ![...xb.keys()].some(k => /shipping_options\[\d+\]\[shipping_rate_data\]\[metadata\]\[method\]/.test(k) && xb.get(k) === "omniva"),
    "v41c express: paštomatas nepasirinktas - kurjerio būdai, adresas iš piniginės"
  );
  calls.length = 0;
  await shop.checkout(req(`${F}/checkout`, { body: { express: "cart", items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "omniva", locker: { zip: "55512", name: "Kauno paštomatas" } } } }));
  const xc = calls.find(c => c.url.endsWith("/checkout/sessions"))?.body;
  check(xc.get("return_url") === "https://vaidore.com/aciu?s={CHECKOUT_SESSION_ID}" && /Kauno paštomatas/.test(xc.get("shipping_options[0][shipping_rate_data][display_name]")) && !xc.has("name_collection[individual][enabled]"), "v41c express krepšelyje: pasirinktas paštomatas, vardas - iš piniginės");
  globalThis.stripeElementsFail = true;
  er = await res(await shop.checkout(req(`${F}/checkout`, { body: { express: "cart", items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "dpd" } } })));
  check(er.status === 502 && !er.body.url, "v41c express: Stripe klaida - mygtuko nėra (Stripe puslapis nekuriamas)");
  globalThis.stripeElementsFail = false;
  globalThis.stripeElementsFail = true;
  calls.length = 0;
  er = await res(await shop.checkout(req(`${F}/checkout`, { body: { ui: "elements", items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "dpd" } } })));
  check(er.status === 200 && er.body.url === "https://checkout.stripe.com/x" && calls.filter(c => c.url.endsWith("/checkout/sessions")).length === 2, "v41: Stripe atmetė parduotuvės apmokėjimą - atsarginis Stripe puslapis");
  globalThis.stripeElementsFail = false;
  S.payments = { publishableKey: "pk_test_abc123", inShop: false };
  er = await res(await shop.checkout(req(`${F}/checkout`, { body: { ui: "elements", items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "dpd" } } })));
  check(er.body.url && !er.body.client_secret, "v41: administravime išjungta - Stripe puslapis");
  er = await res(await shop.checkout(req(`${F}/checkout`, { body: { express: "product", items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "dpd" } } })));
  check(er.status === 200 && er.body.ui === "elements" && er.body.client_secret, "v41e express: Stripe puslapis + Apple Pay mygtukai prekėse (nepriklauso nuo apmokėjimo lango)");
  S.payments = { publishableKey: "pk_test_abc123", inShop: false, express: false };
  calls.length = 0;
  er = await res(await shop.checkout(req(`${F}/checkout`, { body: { express: "product", items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "dpd" } } })));
  check(er.status === 200 && er.body.ui === "none" && !calls.some(c => c.url.endsWith("/checkout/sessions")), "v41c express: administravime išjungta - mygtukų nėra, sesija nekuriama");
  delete S.payments;
}

// ── v33e: anglų kalba - Stripe langas, grįžimo adresai, pavadinimai ir klaidos pirkėjo kalba ──
calls.length = 0;
db.products.find(p => p.id === "arven").i18n = { en: { name: "Arven", tagline: "Bergamot, pepper and ambroxan" } };
await shop.checkout(req(`${F}/checkout`, { body: { lang: "en", items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "dpd" }, gift: { on: true }, site: "https://vakomb.github.io/vaidore" } }));
cb = calls.find(c => c.url.endsWith("/checkout/sessions"))?.body;
check(
  cb.get("locale") === "en-GB" && cb.get("success_url") === "https://vakomb.github.io/vaidore/en/thank-you?s={CHECKOUT_SESSION_ID}" && cb.get("cancel_url") === "https://vakomb.github.io/vaidore/en/cart" && cb.get("metadata[lang]") === "en",
  "checkout EN: Stripe angliškai (en-GB), grįžimas į en/thank-you ir en/cart, kalba metaduomenyse"
);
check(
  !cb.has("line_items[0][price_data][product_data][description]") && cb.get("line_items[1][price_data][product_data][name]") === "Gift wrapping" && cb.get("shipping_options[0][shipping_rate_data][display_name]") === "DPD courier to your door",
  "checkout EN: prekė, pakavimas ir pristatymo būdas - angliškai"
);
r = await res(await shop.checkout(req(`${F}/checkout`, { body: { lang: "en", items: [{ id: "arven", ml: 33, qty: 99 }] } })));
check(r.status === 400 && r.body.code === "bad_qty" && r.body.error === "Invalid quantity", "checkout EN: klaida - kodas ir tekstas angliškai");
r = await res(await shop.checkout(req(`${F}/checkout`, { body: { items: [{ id: "arven", ml: 33, qty: 99 }] } })));
check(r.body.code === "bad_qty" && r.body.error === "Neteisingas kiekis" && tx("en", "low_stock", { name: "X", n: 2 }) === "X: only 2 left", "checkout LT: klaida lietuviškai (numatyta)");
// v33g: pristatymas pagal šalis (settings.zones)
calls.length = 0;
r = await res(await shop.checkout(req(`${F}/checkout`, { body: { lang: "en", items: [{ id: "vanor", ml: 33, qty: 1 }], shipping: { country: "DE" } } })));
cb = calls.find(c => c.url.endsWith("/checkout/sessions"))?.body;
check(
  r.status === 200 && cb.get("shipping_address_collection[allowed_countries][0]") === "DE" && cb.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]") === "1899" && cb.get("shipping_options[0][shipping_rate_data][delivery_estimate][maximum][value]") === "4" && cb.get("metadata[country]") === "DE" && !cb.has("shipping_options[1][shipping_rate_data][display_name]"),
  "zonos: Vokietija su kvepalais - tik DPD kurjeris 18,99 €, 3-4 d. d. (LP Express - be kvepalų), adresas tik DE"
);
r = await res(await shop.checkout(req(`${F}/checkout`, { body: { lang: "en", items: [{ id: "vanor", ml: 33, qty: 1 }], shipping: { country: "CY", method: "lpexpress-courier" } } })));
check(r.status === 400 && r.body.code === "method_perfume", "zonos: kvepalų (alkoholis) į Kiprą siųsti negalima - aiški klaida");
r = await res(await shop.checkout(req(`${F}/checkout`, { body: { items: [{ id: "vanor", ml: 33, qty: 1 }], shipping: { country: "US" } } })));
check(r.status === 400 && r.body.code === "no_country", "zonos: šalis ne iš sąrašo - atmetama");
calls.length = 0;
r = await res(await shop.checkout(req(`${F}/checkout`, { body: { items: [{ id: "vanor", ml: 100, qty: 2 }], shipping: { country: "LV", method: "dpd" } } })));
cb = calls.find(c => c.url.endsWith("/checkout/sessions"))?.body;
check(r.status === 200 && cb.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]") === "0", "zonos: nemokamo pristatymo riba - pagal šalies zoną");
r = await res(await shop.checkout(req(`${F}/checkout`, { body: { items: [{ id: "zv-test", ml: 200, qty: 1 }], shipping: { country: "LT", method: "lpexpress" } } })));
check(r.status === 400 && r.body.code === "locker_needed", "zonos: LP Express be paštomato - klaida „Pasirinkite paštomatą“");
r = await res(await shop.checkout(req(`${F}/checkout`, { body: { items: [{ id: "vanor", ml: 33, qty: 1 }], shipping: { country: "LT", method: "lpexpress" } } })));
check(r.status === 400 && r.body.code === "method_perfume", "zonos: LP Express kvepalų neveža (alkoholis > 70 %) - aiški klaida");
calls.length = 0;
r = await res(await shop.checkout(req(`${F}/checkout`, { body: { items: [{ id: "vanor", ml: 33, qty: 1 }], shipping: { country: "LV", method: "dpd-locker", locker: { name: "Rīga, Galerija Centrs" } } } })));
cb = calls.find(c => c.url.endsWith("/checkout/sessions"))?.body;
check(r.status === 200 && /DPD Pickup paštomatas · Rīga, Galerija Centrs/.test(cb.get("metadata[locker]")) && cb.get("metadata[carrier]") === "dpd.locker" && cb.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]") === "599", "zonos: DPD Pickup paštomatas Latvijoje - 5,99 €, pavadinimas užsakyme");
// v59: DPD paštomatai iš sąrašo Latvijoje (be numerio) ir Estijoje (numeris EE9xxxx) - pavadinimas, adresas, miestas užsakyme
calls.length = 0;
r = await res(await shop.checkout(req(`${F}/checkout`, { body: { items: [{ id: "vanor", ml: 33, qty: 1 }], shipping: { country: "LV", method: "dpd-locker", locker: { zip: "", name: "Paku Skapis Akropole", addr: "Latgales iela 257", city: "Rīga", cc: "LV", carrier: "dpd" } } } })));
cb = calls.find(c => c.url.endsWith("/checkout/sessions"))?.body;
check(r.status === 200 && cb.get("metadata[locker]") === "DPD Pickup paštomatas · Paku Skapis Akropole · Latgales iela 257, Rīga" && /Paku Skapis Akropole/.test(cb.get("shipping_options[0][shipping_rate_data][display_name]")), "v59: DPD paštomatas Latvijoje iš sąrašo - pavadinimas, adresas ir miestas užsakyme");
calls.length = 0;
r = await res(await shop.checkout(req(`${F}/checkout`, { body: { items: [{ id: "vanor", ml: 33, qty: 1 }], shipping: { country: "EE", method: "dpd-locker", locker: { zip: "EE90002", name: "Tallinna Kristiine keskus", addr: "Endla 45", city: "Tallinn", cc: "EE", carrier: "dpd" } } } })));
cb = calls.find(c => c.url.endsWith("/checkout/sessions"))?.body;
check(r.status === 200 && cb.get("metadata[locker]") === "DPD Pickup paštomatas · EE90002 · Tallinna Kristiine keskus · Endla 45, Tallinn" && cb.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]") === "699", "v59: DPD paštomatas Estijoje - numeris EE90002 užsakyme, 6,99 €");
const Z = S.zones;
const EU = "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" ");
const zc = Z.flatMap(z => z.countries);
check(zc.length === 28 && new Set(zc).size === 28 && [...EU, "GB"].every(c => zc.includes(c)), "zonos: visos 27 ES šalys ir Jungtinė Karalystė - kiekviena vienoje zonoje");
check(Z.every(z => z.methods.every(m => (m.carrier === "lpexpress" ? m.perfume === false : true) && m.price > 0 && /^\d+(-\d+)?$/.test(m.days))) && Z.every(z => z.methods.some(m => m.perfume !== false) || ["CY", "MT"].includes(z.countries[0])), "zonos: LP Express - be kvepalų; kvepalai siunčiami visur, išskyrus Kiprą ir Maltą");

const routesEn = JSON.parse(fs.readFileSync(path.join(root, "src/i18n/routes.json"), "utf8")).paths;
check(Object.entries(EN_PATHS).every(([lt, en]) => routesEn[lt] === en), "serverio angliški prekių adresai sutampa su src/i18n/routes.json");
// v73: lenkų kalba - serverio adresai sutampa su programėlės, rinkos numatytoji kalba - be priešdėlio
const routesPl = JSON.parse(fs.readFileSync(path.join(root, "src/i18n/routes.json"), "utf8")).pl.paths;
check(Object.entries(PL_PATHS).every(([lt, pl]) => routesPl[lt] === pl), "serverio lenkiški prekių adresai sutampa su src/i18n/routes.json");
check(
  pubPath("pl", "aciu", "pl") === "dziekujemy" && pubPath("en", "aciu", "pl") === "en/thank-you" && pubPath("lt", "aciu", "pl") === "lt/aciu" && pubPath("pl", "krepselis") === "pl/koszyk",
  "v73: adresai vaidore.pl - lenkiškai be priešdėlio, angliškai en/…, lietuviškai lt/…"
);
calls.length = 0;
db.products.find(p => p.id === "arven").i18n = { ...db.products.find(p => p.id === "arven").i18n, pl: { name: "Świeca zapachowa ARVEN" } };
await shop.checkout(req(`${F}/checkout`, { body: { lang: "pl", items: [{ id: "arven", ml: 33, qty: 1 }], shipping: { method: "dpd" }, site: "https://vakomb.github.io/vaidore" } }));
cb = calls.find(c => c.url.endsWith("/checkout/sessions"))?.body;
check(
  cb.get("locale") === "pl" && cb.get("success_url") === "https://vakomb.github.io/vaidore/pl/dziekujemy?s={CHECKOUT_SESSION_ID}" && cb.get("cancel_url") === "https://vakomb.github.io/vaidore/pl/koszyk" && cb.get("metadata[lang]") === "pl",
  "checkout PL: Stripe lenkiškai (locale pl), grįžimas į pl/dziekujemy ir pl/koszyk"
);
check(
  String(cb.get("line_items[0][price_data][product_data][name]")).startsWith("Świeca zapachowa ARVEN") && cb.get("shipping_options[0][shipping_rate_data][display_name]") === "Kurier DPD pod drzwi",
  "checkout PL: prekė ir pristatymo būdas - lenkiškai"
);
r = await res(await shop.checkout(req(`${F}/checkout`, { body: { lang: "pl", items: [{ id: "arven", ml: 33, qty: 99 }] } })));
check(r.status === 400 && r.body.code === "bad_qty" && !/[ąčęėįšųūž]/i.test(r.body.error.replace(/[ąęż]/gi, "")), `checkout PL: klaida lenkiškai (${r.body.error})`);

// ── order (padėkos puslapis) ──
calls.length = 0;
r = await res(await shop.orderInfo(req(`${F}/order?s=${session.id}`, { method: "GET" })));
check(r.status === 200 && r.body.paid && r.body.credit?.code === "VD-E5F6G7H8" && r.body.credit.amount === 1980, `order: kodas ${r.body.credit?.code}`);
const promoCall = calls.find(c => c.url.endsWith("/promotion_codes"));
check(promoCall?.body.get("restrictions[minimum_amount]") === String(S.sampleCredit.minOrder * 100) && promoCall.body.get("max_redemptions") === "1", "kodas: vienkartinis, užsakymui nuo buteliuko kainos");
check(promoCall?.headers["Idempotency-Key"] === `vd-promo-${session.id}`, "kodas: Stripe idempotency raktas");
check(db.orders.length === 1 && db.orders[0].user_id === "u1" && db.orders[0].credit_code === "VD-E5F6G7H8", "order: užsakymas įrašytas su paskyra ir kodu");
const it = db.orders[0].items;
check(it.length === 2 && it[0].ml === 100 && it[1].picks.length === 5 && db.orders[0].product_ids.includes("noirelle"), "order: eilutės (buteliukas, rinkinys su kvapais), be pakavimo eilutės");
check(!JSON.stringify(r.body).includes("ona@"), "order: asmens duomenų negrąžina");
calls.length = 0;
await shop.orderInfo(req(`${F}/order?s=${session.id}`, { method: "GET" }));
check(!calls.some(c => c.url.endsWith("/coupons")) && db.orders.length === 1, "order: antrą kartą - nei naujo kodo, nei naujo užsakymo");
r = await res(await shop.orderInfo(req(`${F}/order?s=../../x`, { method: "GET" })));
check(r.status === 400, "order: neteisingas id → 400");

// ── webhook ──
const raw = JSON.stringify({ type: "checkout.session.completed", data: { object: { id: session.id } } });
const t = Math.floor(Date.now() / 1000);
const { createHmac } = await import("node:crypto");
const sig = createHmac("sha256", "whsec_test").update(`${t}.${raw}`).digest("hex");
check(await verifySignature(raw, `t=${t},v1=${sig}`, "whsec_test"), "webhook: teisingas parašas priimamas");
check(!(await verifySignature(raw + " ", `t=${t},v1=${sig}`, "whsec_test")), "webhook: pakeistas tekstas atmetamas");
check(!(await verifySignature(raw, `t=${t - 1000},v1=${sig}`, "whsec_test")), "webhook: senas parašas atmetamas");
r = await res(await shop.webhook(req(`${F}/stripe-webhook`, { body: raw, headers: { "stripe-signature": "t=1,v1=00" } })));
check(r.status === 400, "webhook: be teisingo parašo → 400");
calls.length = 0;
r = await res(await shop.webhook(req(`${F}/stripe-webhook`, { body: raw, headers: { "stripe-signature": `t=${t},v1=${sig}` } })));
const mails = calls.filter(c => c.url.includes("resend"));
check(r.status === 200 && r.body.inserted === false && mails.length === 2, "webhook: užsakymą jau įrašė padėkos puslapis - laiškai vis tiek išsiunčiami (2)");
calls.length = 0;
r = await res(await shop.webhook(req(`${F}/stripe-webhook`, { body: raw, headers: { "stripe-signature": `t=${t},v1=${sig}` } })));
check(r.status === 200 && !calls.some(c => c.url.includes("resend")), "webhook: pakartotinis - laiškų nekartoja");
// v41: siuntėjas - patvirtintas domenas (ne gmail.com); neišsiųsta - mailed grąžinamas į false
{
  const shop2 = createShop({ ...env, MAIL_FROM: "Vaidore <vakomb@gmail.com>" });
  db.orders[0].mailed = false;
  calls.length = 0;
  await shop2.webhook(req(`${F}/stripe-webhook`, { body: raw, headers: { "stripe-signature": `t=${t},v1=${sig}` } }));
  const m2 = calls.filter(c => c.url.includes("resend")).map(c => c.body);
  check(m2.length === 2 && m2.every(x => x.from === "Vaidore <info@vaidore.com>") && m2.every(x => !/@vaidore\.com$/.test(x.reply_to || "")), "v41 laiškai: siuntėjas info@vaidore.com (ne gmail.com), atsakymai - ne į vaidore.com");
  globalThis.resendDomainFail = true;
  db.orders[0].mailed = false;
  await shop2.webhook(req(`${F}/stripe-webhook`, { body: raw, headers: { "stripe-signature": `t=${t},v1=${sig}` } }));
  check(db.orders[0].mailed === false, "v41 laiškai: neišsiųsta - pažymima, kad bus bandoma vėl");
  globalThis.resendDomainFail = false;
  db.orders[0].mailed = true;
}
const owner = mails[0]?.body;
check(owner?.to?.[0] === S.company.email && /Kauno paštomatas/.test(owner.html) && /Su gimtadieniu/.test(owner.html) && /VD-E5F6G7H8/.test(owner.html), "webhook: savininko laiške - paštomatas, rašteliukas, kodas");
const conf = mails[1]?.body;
check(
  conf?.to?.[0] === "ona@example.com" && /užsakymas E5F6G7H8 gautas/.test(conf.subject) && /Vaidore Safrane · 100 ml/.test(conf.html) && /Dovanų pakavimas/.test(conf.html) && /VD-E5F6G7H8/.test(conf.html) && /Kauno paštomatas/.test(conf.html) && /lang="lt"/.test(conf.html) && /salygos/.test(conf.html),
  "v39 webhook: patvirtinimas pirkėjui lietuviškai - prekės, pakavimas, paštomatas, mėginukų kodas, sąlygos"
);
check(mails[0].headers["Idempotency-Key"] === `vd-owner-${session.id}` && mails[1].headers["Idempotency-Key"] === `vd-confirm-${session.id}` && mails[0].body.reply_to === "ona@example.com", "v39 webhook: laiškai su idempotency raktais, atsakymas savininko laiške - pirkėjui");

// ── admin ──
r = await res(await shop.admin(req(`${F}/admin`, { token: "eyJ.user", body: { action: "ship", order_id: "o1" } })));
check(r.status === 403, "admin: ne administratorius → 403");
r = await res(await shop.admin(req(`${F}/admin`, { body: { action: "ship", order_id: "o1" } })));
check(r.status === 403, "admin: be prisijungimo → 403");
calls.length = 0;
r = await res(await shop.admin(req(`${F}/admin`, { token: "eyJ.admin", body: { action: "ship", order_id: "o1", tracking: "CC123456789EE" } })));
check(r.status === 200 && db.orders[0].status === "shipped" && db.orders[0].tracking === "CC123456789EE" && r.body.mailed, "admin: „Išsiųsta“ + siuntos nr. + laiškas pirkėjui");
r = await res(await shop.admin(req(`${F}/admin`, { token: "eyJ.admin", body: { action: "refund", order_id: "o1" } })));
check(r.status === 200 && calls.some(c => c.url.endsWith("/refunds") && c.body.get("payment_intent") === "pi_1") && db.orders[0].status === "refunded", "admin: pinigų grąžinimas per Stripe + likučiai");
r = await res(await shop.admin(req(`${F}/admin`, { token: "eyJ.admin", body: { action: "refund", order_id: "o1" } })));
check(r.status === 409, "admin: antrą kartą grąžinti negalima");
// v39: dalinis grąžinimas, webhook charge.refunded (laiškas, suma, likučiai), ginčas, nepavykęs mokėjimas
const hook = async ev => {
  const raw2 = JSON.stringify(ev);
  const t2 = Math.floor(Date.now() / 1000);
  const sig2 = createHmac("sha256", "whsec_test").update(`${t2}.${raw2}`).digest("hex");
  return res(await shop.webhook(req(`${F}/stripe-webhook`, { body: raw2, headers: { "stripe-signature": `t=${t2},v1=${sig2}` } })));
};
Object.assign(db.orders[0], { status: "shipped", amount_refunded: 0, lang: "lt" });
calls.length = 0;
r = await res(await shop.admin(req(`${F}/admin`, { token: "eyJ.admin", body: { action: "refund", order_id: "o1", amount: 500 } })));
check(r.status === 200 && r.body.partial && calls.find(c => c.url.endsWith("/refunds"))?.body.get("amount") === "500" && !calls.some(c => c.url.endsWith("vd_refund_order")) && db.orders[0].status === "shipped", "v39 admin: dalinis grąžinimas 5 € - likučiai ir būsena nekeičiami");
r = await res(await shop.admin(req(`${F}/admin`, { token: "eyJ.admin", body: { action: "refund", order_id: "o1", amount: 999999 } })));
check(r.status === 400, "v39 admin: daugiau nei sumokėta - atmetama");
calls.length = 0;
r = await hook({ type: "charge.refunded", data: { object: { id: "ch_1", payment_intent: "pi_1", amount_refunded: 500, refunded: false } } });
let rm = calls.find(c => c.url.includes("resend"))?.body;
check(r.status === 200 && db.orders[0].amount_refunded === 500 && db.orders[0].status === "shipped" && /grąžinome 5,00 € už užsakymą E5F6G7H8/.test(rm?.subject || ""), "v39 webhook charge.refunded: dalinis - suma įrašyta, laiškas pirkėjui");
calls.length = 0;
r = await hook({ type: "charge.refunded", data: { object: { id: "ch_1", payment_intent: "pi_1", amount_refunded: 500, refunded: false } } });
check(r.status === 200 && !calls.some(c => c.url.includes("resend")), "v39 webhook charge.refunded: pakartotinis - laiško nekartoja");
calls.length = 0;
r = await hook({ type: "charge.refunded", data: { object: { id: "ch_1", payment_intent: "pi_1", amount_refunded: 15540, refunded: true } } });
rm = calls.find(c => c.url.includes("resend"))?.body;
check(r.body.full && calls.some(c => c.url.endsWith("vd_refund_order")) && db.orders[0].status === "refunded" && /150,40 €/.test(rm?.subject || "") && /grąžinta visa suma/.test(rm?.html || ""), "v39 webhook charge.refunded: visa suma (ir iš Stripe skydelio) - „Grąžinta“, likučiai atgal, laiškas");
calls.length = 0;
r = await hook({ type: "charge.dispute.created", data: { object: { id: "du_1", payment_intent: "pi_1", amount: 15540, reason: "fraudulent", livemode: false, evidence_details: { due_by: 1800000000 } } } });
rm = calls.find(c => c.url.includes("resend"))?.body;
check(r.status === 200 && db.orders[0].dispute?.reason === "fraudulent" && rm?.to?.[0] === S.company.email && /E5F6G7H8/.test(rm.subject) && /dashboard\.stripe\.com\/test\/disputes\/du_1/.test(rm.html), "v39 webhook ginčas: pažymėta užsakyme, savininkui laiškas su nuoroda");
calls.length = 0;
session.metadata.lang = "en";
r = await hook({ type: "checkout.session.async_payment_failed", data: { object: { id: session.id } } });
rm = calls.find(c => c.url.includes("resend"))?.body;
check(r.status === 200 && rm?.to?.[0] === "ona@example.com" && /payment didn't go through/.test(rm.subject) && /en\/cart/.test(rm.html), "v39 webhook: nepavykęs atidėtas mokėjimas - laiškas pirkėjui jo kalba su nuoroda į krepšelį");
r = await hook({ type: "customer.created", data: { object: {} } });
check(r.status === 200 && r.body.ignored === "customer.created", "v39 webhook: kiti įvykiai - praleidžiami (200)");
delete session.metadata.lang;

r = await res(await shop.admin(req(`${F}/admin`, { token: "eyJ.admin", body: { action: "restock-notify", product_id: "arven" } })));
check(r.status === 200 && r.body.sent === 1 && db.restock[0].notified, "admin: „Pranešti, kai bus“ laiškai išsiųsti ir pažymėti");
db.restock.push({ id: "r2", product_id: "arven", email: "waiting@example.com", notified: false, lang: "en" });
calls.length = 0;
r = await res(await shop.admin(req(`${F}/admin`, { token: "eyJ.admin", body: { action: "restock-notify", product_id: "arven" } })));
const enMail = calls.find(c => c.url.includes("resend"))?.body;
check(r.body.sent === 1 && enMail?.subject === "Arven - back in stock" && /en\/perfumes\/arven/.test(enMail.html) && /lang="en"/.test(enMail.html), "admin: „Back in stock“ laiškas angliškai su en/perfumes nuoroda");

// ── Kvapo importas pašalintas - veiksmo nebėra ──
r = await res(await shop.admin(req(`${F}/admin`, { token: "eyJ.admin", body: { action: "import", url: "https://allegro.pl/oferta/x" } })));
check(r.status === 400, "admin: importo veiksmo nebėra");

// ── v40: nuolaidų variklis (promo.js - tas pats parduotuvėje ir serveryje) ──
{
  const L = (id, price, type, scent = "", o = {}) => ({ key: id, id, qty: 1, price, type, scent, cats: [], ...o });
  const SETP = normPromo({ id: "set", kind: "tiers", rule: { group: "scent", distinct: "product", tiers: [{ n: 2, pct: 5 }, { n: 3, pct: 10 }] } });
  let pc = priceCart([L("a", 1000, "zvakes", "x"), L("b", 2000, "difuzoriai", "x"), L("c", 1000, "aliejai", "x"), L("d", 1000, "zvakes", "y")], [SETP]);
  check(pc.discount === 400 && pc.lines[3].disc === 0 && pc.applied[0]?.id === "set", "nuolaidos: kvapo rinkinys - 3 to paties kvapo formos -10 %, kito kvapo prekė - be nuolaidos");
  pc = priceCart([L("a", 1000, "zvakes", "x", { qty: 2 })], [SETP]);
  check(pc.discount === 0 && pc.hints[0]?.need === 1, "nuolaidos: rinkinys - ta pati prekė 2 kartus nesiskaičiuoja (skirtingos formos), patarimas „dar 1“");
  const MIX = normPromo({ id: "mix", kind: "tiers", rule: { target: { types: ["zvakes"] }, distinct: "scent", tiers: [{ n: 3, pct: 15 }] } });
  check(priceCart([L("a", 1000, "zvakes", "x"), L("b", 1000, "zvakes", "y"), L("c", 1000, "zvakes", "z")], [MIX]).discount === 450, "nuolaidos: 3 skirtingų kvapų žvakės -15 %");
  check(priceCart([L("a", 1000, "zvakes", "x"), L("b", 1000, "zvakes", "x"), L("c", 1000, "zvakes", "z")], [MIX]).discount === 0, "nuolaidos: 3 žvakės, bet tik 2 kvapai - nuolaidos nėra");
  const B3 = normPromo({ id: "b3", kind: "bundle", rule: { n: 3, reward: "free" } });
  check(priceCart([L("a", 1000, "x", "", { qty: 4 }), L("b", 500, "x", "", { qty: 2 })], [B3]).discount === 1500, "nuolaidos: perki 3 - pigiausia grupėje nemokamai (6 prekės - 2 grupės: 10 € + 5 €)");
  const B2 = normPromo({ id: "b2", kind: "bundle", rule: { n: 2, reward: "price", value: 20 } });
  check(priceCart([L("a", 1299, "x"), L("b", 1499, "x")], [B2]).total === 2000, "nuolaidos: 2 už 20 €");
  const AM = normPromo({ id: "am", kind: "amount", min_total: 30, rule: { amount: 5 } });
  pc = priceCart([L("a", 1999, "x"), L("b", 1500, "y")], [AM]);
  check(pc.discount === 500 && pc.lines.reduce((s, l) => s + l.disc, 0) === 500 && priceCart([L("a", 1999, "x")], [AM]).discount === 0, "nuolaidos: -5 € nuo 30 € - paskirstoma prekėms, mažesniam krepšeliui netaikoma");
  const PCT = normPromo({ id: "pct", kind: "percent", rule: { target: { types: ["difuzoriai"] }, pct: 20 } });
  pc = priceCart([L("a", 1000, "zvakes", "x"), L("b", 2000, "difuzoriai", "x")], [SETP, PCT]);
  check(pc.lines[1].disc === 400 && pc.lines[0].disc === 0 && pc.discount === 400, "nuolaidos: nesumuojamos - prekei viena, naudingiausia (difuzorius -20 % vietoj rinkinio -5 %)");
  const CODE = normPromo({ id: "code", kind: "percent", code: "vasara 10", stack: true, rule: { pct: 10 } });
  check(CODE.code === "VASARA10" && priceCart([L("a", 1000, "x")], [CODE]).discount === 0 && priceCart([L("a", 1000, "x")], [CODE], { codes: ["vasara10"] }).discount === 100, "nuolaidos: kodas - tik įvedus (didžiosios raidės, be tarpų)");
  check(priceCart([L("a", 1000, "difuzoriai")], [PCT, CODE], { codes: ["VASARA10"] }).discount === 280, "nuolaidos: sumuojama (kodas) - po kitų nuolaidų");
  const GIFT = normPromo({ id: "g", kind: "gift", rule: { needs: ["zvakes", "difuzoriai"], choices: { types: ["aliejai"] } } });
  pc = priceCart([L("a", 1000, "zvakes"), L("b", 2000, "difuzoriai"), L("o", 699, "aliejai", "", { gift: "g" })], [GIFT]);
  check(pc.lines[2].total === 0 && pc.total === 3000 && !pc.badGifts.length && pc.gifts[0]?.ok === true, "nuolaidos: dovana - žvakė + difuzorius → aliejus 0 €");
  pc = priceCart([L("a", 1000, "zvakes"), L("o", 699, "aliejai", "", { gift: "g" })], [GIFT]);
  check(pc.badGifts[0] === "o" && pc.hints.some(h => h.kind === "gift" && h.missing.includes("difuzoriai")), "nuolaidos: dovana be sąlygos - netinkama, patarimas ko trūksta");
  check(priceCart([L("a", 1000, "zvakes"), L("o", 699, "zvakes", "", { gift: "g" })], [GIFT]).badGifts.length === 1, "nuolaidos: dovana ne iš leidžiamų kategorijų - netinkama");
  const SHIP = normPromo({ id: "s", kind: "ship", min_total: 25, rule: {} });
  check(priceCart([L("a", 2500, "x")], [SHIP]).freeShip && !priceCart([L("a", 2400, "x")], [SHIP]).freeShip, "nuolaidos: nemokamas pristatymas nuo 25 €");
  const now = Date.parse("2026-12-10T12:00:00Z");
  check(
    !promoLive(normPromo({ id: "t", kind: "ship", starts_at: "2026-12-11T00:00:00Z" }), { now }) &&
      !promoLive(normPromo({ id: "t", kind: "ship", ends_at: "2026-12-09T00:00:00Z" }), { now }) &&
      !promoLive(normPromo({ id: "t", kind: "ship", usage_limit: 5, used: 5 }), { now }) &&
      !promoLive(normPromo({ id: "t", kind: "ship", on: false }), { now }) &&
      promoLive(normPromo({ id: "t", kind: "ship", starts_at: "2026-12-01T00:00:00Z", ends_at: "2026-12-31T00:00:00Z", usage_limit: 5, used: 4 }), { now }),
    "nuolaidos: datos, panaudojimų riba, išjungta"
  );
  check(promoCode(" vd 15 ") === "VD15" && normPromo({ kind: "nėra" }) === null, "nuolaidos: kodo forma; nežinoma rūšis atmetama");
}

// ── v40: checkout su nuolaidomis (kainas perskaičiuoja serveris) ──
{
  db.products.push(
    { id: "zv-a", type: "zvakes", name: "ŽVAKĖ A", scent_id: "ka", visible: true, stock: null, sizes: [{ ml: 180, unit: "g", price: 14.99 }] },
    { id: "dif-a", type: "difuzoriai", name: "DIFUZORIUS A", scent_id: "ka", visible: true, stock: null, sizes: [{ ml: 100, price: 16.99 }] },
    { id: "al-b", type: "aliejai", name: "ALIEJUS B", scent_id: "kb", visible: true, stock: null, sizes: [{ ml: 10, price: 6.99 }] }
  );
  db.promotions.push(
    { id: "kvapo-rinkinys", on: true, kind: "tiers", name: "Kvapo rinkinys", label: "Kvapo rinkinys", rule: { group: "scent", distinct: "product", tiers: [{ n: 2, pct: 5 }, { n: 3, pct: 10 }] }, i18n: { en: { label: "Scent set" } } },
    { id: "dovana", on: true, kind: "gift", name: "Aliejus dovanų", label: "Aliejus dovanų", rule: { needs: ["zvakes", "difuzoriai"], choices: { types: ["aliejai"] } } },
    { id: "kodas", on: true, kind: "percent", name: "Kodas", label: "Kodas", code: "VAIDORE10", stack: true, used: 0, usage_limit: 100, rule: { pct: 10 } },
    { id: "isjungta", on: false, kind: "percent", name: "Išjungta", label: "Išjungta", rule: { pct: 50 } }
  );
  const co = async body => {
    calls.length = 0;
    const out = await res(await shop.checkout(req(`${F}/checkout`, { body: { shipping: { method: "dpd" }, ...body } })));
    return { ...out, b: calls.find(c => c.url.endsWith("/checkout/sessions"))?.body };
  };
  let x = await co({ items: [{ id: "zv-a", ml: 180, qty: 1 }, { id: "dif-a", ml: 100, qty: 1 }] });
  check(
    x.status === 200 && x.b.get("line_items[0][price_data][unit_amount]") === "1424" && x.b.get("line_items[1][price_data][unit_amount]") === "1614" && /^Buvo 14,99 €$/.test(x.b.get("line_items[0][price_data][product_data][description]")),
    "checkout: kvapo rinkinys - kainos su nuolaida eilutėse (14,24 € + 16,14 €), Stripe aprašyme - nuolaida"
  );
  check(x.b.get("metadata[promos]") === "kvapo-rinkinys" && x.b.get("metadata[discount_cents]") === "160" && !x.b.has("metadata[code]"), "checkout: metaduomenyse - pritaikytos nuolaidos ir suma");
  x = await co({ items: [{ id: "zv-a", ml: 180, qty: 3 }] });
  check(x.b.get("line_items[0][price_data][unit_amount]") === "1499" && x.b.get("line_items[0][quantity]") === "3" && !x.b.has("metadata[promos]"), "checkout: ta pati prekė 3 kartus - rinkinio nuolaidos nėra");
  x = await co({ items: [{ id: "zv-a", ml: 180, qty: 1 }, { id: "dif-a", ml: 100, qty: 1 }, { id: "al-b", ml: 10, qty: 1, gift: "dovana" }] });
  check(x.status === 200 && x.b.get("line_items[2][price_data][unit_amount]") === "0" && /^Dovana$/.test(x.b.get("line_items[2][price_data][product_data][description]")), "checkout: dovana - 0 € eilutė „Dovana · Aliejus dovanų“");
  x = await co({ items: [{ id: "zv-a", ml: 180, qty: 1 }, { id: "al-b", ml: 10, qty: 1, gift: "dovana" }] });
  check(x.status === 409 && !x.b, "checkout: dovana be įvykdytos sąlygos → 409 (Stripe sesija nekuriama)");
  x = await co({ items: [{ id: "al-b", ml: 10, qty: 2 }], code: "vaidore 10" });
  check(x.status === 200 && x.b.get("line_items[0][price_data][unit_amount]") === "629" && x.b.get("metadata[code]") === "VAIDORE10" && x.b.get("metadata[promos]") === "kodas", "checkout: nuolaidos kodas -10 % (tikrina serveris)");
  x = await co({ items: [{ id: "al-b", ml: 10, qty: 1 }], code: "NETIKRAS" });
  check(x.status === 400 && /kodo/i.test(x.body.error), "checkout: neteisingas kodas → 400");
  x = await co({ items: [{ id: "al-b", ml: 10, qty: 1 }] });
  check(x.b.get("line_items[0][price_data][unit_amount]") === "699", "checkout: išjungta nuolaida netaikoma, kodo nuolaida be kodo - netaikoma");
  r = await res(await shop.promo(req(`${F}/promo`, { body: { code: "vaidore10" } })));
  check(r.status === 200 && r.body.promo?.id === "kodas" && r.body.promo.rule.pct === 10 && !("used" in r.body.promo) && !("limit" in r.body.promo), "promo: teisingas kodas - nuolaida (be panaudojimų skaičiaus)");
  r = await res(await shop.promo(req(`${F}/promo`, { body: { code: "NETIKRAS", lang: "en" } })));
  check(r.status === 404 && /code/.test(r.body.error), "promo: neteisingas kodas → 404 (angliškai)");
  db.promotions.find(p => p.id === "kodas").used = 100;
  r = await res(await shop.promo(req(`${F}/promo`, { body: { code: "VAIDORE10" } })));
  check(r.status === 404, "promo: išnaudotas kodas negalioja");
  // Panaudojimai skaičiuojami tik naujai įrašytam apmokėtam užsakymui
  const keep = { id: session.id, metadata: session.metadata };
  session.id = "cs_test_promoOrder123";
  session.metadata = { ...session.metadata, promos: "kvapo-rinkinys,dovana" };
  calls.length = 0;
  await shop.orderInfo(req(`${F}/order?s=${session.id}`, { method: "GET" }));
  const used1 = calls.filter(c => c.url.endsWith("/rpc/vd_promo_used"));
  calls.length = 0;
  await shop.orderInfo(req(`${F}/order?s=${session.id}`, { method: "GET" }));
  check(used1.length === 1 && used1[0].body.ids.join() === "kvapo-rinkinys,dovana" && !calls.some(c => c.url.endsWith("/rpc/vd_promo_used")), "užsakymas: nuolaidų panaudojimai pažymimi vieną kartą");
  Object.assign(session, keep);
}

// ── v57: atsiliepimai - rašyti gali visi; apsauga nuo šlamšto; „Patvirtintas pirkėjas“ pagal užsakymą ──
{
  const rv = (body, opt = {}) => shop.review(req(`${F}/review`, { body: { lang: "lt", ms: 9000, ...body }, ...opt }));
  const base = { product_id: "arven", rating: 5, name: "Ona Onaitė", text: "Labai gražus ir ilgai išliekantis kvapas." };
  const n0 = db.reviews.length;
  r = await res(await rv({ ...base, hp: "http://spam" }));
  check(r.status === 200 && db.reviews.length === n0, "atsiliepimas: paslėptas laukas užpildytas (robotas) - tyliai neįrašomas");
  r = await res(await rv({ ...base, ms: 600 }));
  check(r.status === 429 && r.body.code === "review_wait", "atsiliepimas: per greitai pateikta forma - atmetama");
  r = await res(await rv({ ...base, rating: 0 }));
  check(r.status === 400 && r.body.code === "review_rating", "atsiliepimas: be įvertinimo - klaida");
  r = await res(await rv({ ...base, text: "trumpai" }));
  check(r.status === 400 && r.body.code === "review_short", "atsiliepimas: per trumpas tekstas - klaida");
  r = await res(await rv({ ...base, text: "Pigiau rasite https://spam.example čia!!" }));
  check(r.status === 400 && r.body.code === "review_links", "atsiliepimas: nuorodos tekste - atmetama");
  r = await res(await rv({ ...base, product_id: "nera-tokios" }));
  check(r.status === 404 && r.body.code === "review_product", "atsiliepimas: nežinoma prekė - 404");
  r = await res(await rv({ ...base, text: "Very nice and long lasting scent!", lang: "en", rating: 9 }));
  check(r.status === 400 && /star rating/.test(r.body.error), "atsiliepimas: klaida pirkėjo kalba (EN)");
  calls.length = 0;
  r = await res(await rv(base, { headers: { "x-forwarded-for": "10.0.0.1" } }));
  const g = db.reviews.at(-1);
  const mail = calls.find(c => c.url.includes("api.resend.com"));
  check(
    r.status === 200 && !("verified" in r.body) && g?.status === "pending" && g.verified === false && g.user_id === null && g.order_id === null && g.lang === "lt" && db.review_private.at(-1).ip_hash?.length === 32,
    "atsiliepimas: svečias be užsakymo - įrašytas, laukia peržiūros, nepatvirtintas; IP - tik maiša"
  );
  check(!!mail && /Naujas atsiliepimas/.test(mail.body.subject) && /admin\/atsiliepimai/.test(mail.body.html), "atsiliepimas: laiškas savininkui su nuoroda į administravimą");
  r = await res(await rv(base, { headers: { "x-forwarded-for": "10.0.0.1" } }));
  check(r.status === 200 && r.body.duplicate && db.reviews.length === n0 + 1, "atsiliepimas: tas pats tekstas antrą kartą - neįrašomas");
  // Prisijungęs pirkėjas su apmokėtu užsakymu (ta prekė) - patvirtintas automatiškai
  db.orders.push({ id: "o-rev", ref: "REV1", status: "delivered", user_id: "u1", email: "Ona@Example.com", product_ids: ["noirelle", "arven"] });
  r = await res(await rv({ ...base, product_id: "noirelle", text: "Nuostabus kvapas visai dienai, rekomenduoju." }, { token: "eyJ.user" }));
  const u1 = db.reviews.at(-1);
  check(r.status === 200 && r.body.verified === true && u1.verified && !!u1.order_id && u1.user_id === "u1", "atsiliepimas: prisijungęs su užsakymu - „Patvirtintas pirkėjas“ automatiškai");
  // Svečias su el. paštu iš užsakymo - patvirtintas, bet atsakyme to nesakome (kitaip būtų galima sužinoti, ką pirko kitas)
  r = await res(await rv({ ...base, text: "Puikus, jau perku antrą kartą!", email: "ona@example.com" }));
  const g2 = db.reviews.at(-1);
  check(r.status === 200 && !("verified" in r.body) && g2.verified === true && db.review_private.at(-1).email === "ona@example.com", "atsiliepimas: svečias su pirkimo el. paštu - patvirtintas, atsakymas to neatskleidžia");
  r = await res(await rv({ ...base, text: "Kitas tekstas apie kvapą 1", email: "ne@pastas" }));
  check(r.status === 400 && r.body.code === "review_email", "atsiliepimas: neteisingas el. paštas - klaida");
  // Riba pagal IP: 5 per valandą
  for (let i = 0; i < 4; i++) await rv({ ...base, text: `Dar vienas atsiliepimas numeris ${i}` }, { headers: { "x-forwarded-for": "10.0.0.9" } });
  r = await res(await rv({ ...base, text: "Penktas atsiliepimas iš to paties IP" }, { headers: { "x-forwarded-for": "10.0.0.9" } }));
  check(r.status === 200, "atsiliepimas: 5-as per valandą iš to paties IP - priimamas");
  r = await res(await rv({ ...base, text: "Šeštas atsiliepimas iš to paties IP" }, { headers: { "x-forwarded-for": "10.0.0.9" } }));
  check(r.status === 429 && r.body.code === "review_limit", "atsiliepimas: 6-as per valandą iš to paties IP - riba");
  db.orders.pop();
  // v58: nuotraukos - iki 5, formatas tikrinamas pagal baitus, įkeliama į Storage „reviews“ (tik serveris)
  const webp = (() => {
    const b = new Uint8Array(200);
    b.set([0x52, 0x49, 0x46, 0x46, 0xc0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    return `data:image/webp;base64,${Buffer.from(b).toString("base64")}`;
  })();
  const fakeJpeg = `data:image/jpeg;base64,${Buffer.from(new Uint8Array(200).fill(7)).toString("base64")}`;
  r = await res(await rv({ ...base, text: "Su nuotraukomis - labai gražu!", photos: [webp, webp] }, { headers: { "x-forwarded-for": "10.0.0.20" } }));
  const wp = db.reviews.at(-1);
  const ups = storage.filter(x => x.method === "POST");
  check(
    r.status === 200 && r.body.photos === 2 && wp.photos.length === 2 && wp.photos.every(x => x.startsWith(`${SBU}/storage/v1/object/public/reviews/`) && x.endsWith(".webp")) && ups.length === 2 && ups[0].type === "image/webp",
    "atsiliepimas su 2 nuotraukomis - įkelta į Storage „reviews“, adresai įrašyti"
  );
  r = await res(await rv({ ...base, text: "Netikra nuotrauka čia", photos: [fakeJpeg] }, { headers: { "x-forwarded-for": "10.0.0.21" } }));
  check(r.status === 400 && r.body.code === "review_photo_bad", "atsiliepimas: netikra nuotrauka (ne JPEG baitai) - atmetama");
  r = await res(await rv({ ...base, text: "Per daug nuotraukų čia", photos: Array(6).fill(webp) }, { headers: { "x-forwarded-for": "10.0.0.22" } }));
  check(r.status === 400 && r.body.code === "review_photos_max", "atsiliepimas: 6 nuotraukos - daugiausia 5");
  // Administratorius: nuotraukos pašalinimas ir atsiliepimo ištrynimas kartu su nuotraukomis
  storage.length = 0;
  r = await res(await shop.admin(req(`${F}/admin`, { token: "eyJ.admin", body: { action: "review-photo-delete", review_id: wp.id, url: wp.photos[0] } })));
  const del1 = storage.find(x => x.method === "DELETE");
  check(r.status === 200 && wp.photos.length === 1 && r.body.photos.length === 1 && JSON.parse(del1?.body || "{}").prefixes?.length === 1, "administratorius: nuotrauka pašalinta (ir iš Storage)");
  r = await res(await shop.admin(req(`${F}/admin`, { token: "eyJ.user", body: { action: "review-delete", review_id: wp.id } })));
  check(r.status === 403, "atsiliepimo ištrynimas - tik administratoriui");
  r = await res(await shop.admin(req(`${F}/admin`, { token: "eyJ.admin", body: { action: "review-delete", review_id: wp.id } })));
  check(r.status === 200 && !db.reviews.includes(wp) && storage.filter(x => x.method === "DELETE").length === 2, "administratorius: atsiliepimas ištrintas kartu su nuotraukomis");
}

// ── account ──
r = await res(await shop.account(req(`${F}/account`, { body: { action: "delete" } })));
check(r.status === 401, "account: be prisijungimo → 401");
calls.length = 0;
r = await res(await shop.account(req(`${F}/account`, { token: "eyJ.user", body: { action: "delete" } })));
check(r.status === 200 && calls.some(c => c.url === `${SBU}/auth/v1/admin/users/u1` && c.method === "DELETE" && c.headers.apikey === "sb_secret_x"), "account: ištrinama tik savo paskyra (serverio raktu)");

// v73: laiškai pirkėjui lenkiškai (vaidore.pl) - patvirtinimas ir nepavykęs mokėjimas: lenkų kalba, nuorodos - vaidore.pl
{
  const keep = { id: session.id, metadata: session.metadata, line_items: session.line_items, currency: session.currency };
  session.id = "cs_test_pl0000000000PL01";
  session.currency = "pln";
  session.metadata = { ...keep.metadata, lang: "pl", market: "pl", gift: "", gift_note: "", user_id: "" };
  // Stripe eilutės - tokios, kokias sukuria lenkiškas apmokėjimas (prekių pavadinimai lenkiškai)
  session.line_items = { data: [{ description: "Świeca zapachowa ARVEN · 180 g", quantity: 1, amount_total: 6599, price: { unit_amount: 6599, product: { metadata: { product_id: "arven", ml: "33" } } } }] };
  const mailedWas = db.orders[0].mailed;
  db.orders[0].mailed = false; // imitacija: užsakymo laiškai dar nesiųsti
  calls.length = 0;
  r = await hook({ type: "checkout.session.completed", data: { object: { id: session.id } } });
  db.orders[0].mailed = mailedWas;
  const plMails = calls.filter(c => c.url.includes("resend")).map(c => c.body);
  const conf = plMails.find(m => m.to?.[0] === "ona@example.com");
  const own = plMails.find(m => m.to?.[0] === S.company.email);
  const txt = h => String(h || "").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ");
  // Lietuviškos raidės pirkėjo laiške leidžiamos tik tikruose pavadinimuose (įmonės adresas, paštomatas)
  const ltOf = h => txt(h).replace(/Kauno paštomatas|Ukmergė|Deltuvos/g, "").match(/[^\s]*[čėįšųūž][^\s]*/gi) || [];
  const ltLeft = ltOf(conf?.html);
  check(
    !!conf && /lang="pl"/.test(conf.html) && /zamówienie/i.test(conf.subject) && /65,99\s?zł/.test(conf.html) && !/€/.test(txt(conf.html).replace(/19,80 €/, "")) && !ltLeft.length && /href="https:\/\/vaidore\.pl\/regulamin"/.test(conf.html) && !!own && /Užsakymas/.test(own.subject),
    `v73 webhook: patvirtinimas pirkėjui lenkiškai, nuorodos - vaidore.pl (${conf?.subject}; lietuviški žodžiai: ${ltLeft.slice(0, 5).join(", ") || "nėra"}), savininkui - lietuviškai`
  );
  calls.length = 0;
  r = await hook({ type: "checkout.session.async_payment_failed", data: { object: { id: session.id } } });
  const fm = calls.find(c => c.url.includes("resend"))?.body;
  check(
    r.status === 200 && fm?.to?.[0] === "ona@example.com" && !ltOf(fm.html).length && !/[čėįšųūž]/i.test(fm.subject) && /href="https:\/\/vaidore\.pl\/koszyk"/.test(fm.html),
    `v73 webhook: nepavykęs mokėjimas - laiškas lenkiškai, nuoroda https://vaidore.pl/koszyk (${fm?.subject})`
  );
  Object.assign(session, keep);
}

console.log(failed ? `\n✗ Nepavyko: ${failed}` : "\nServerio testai praėjo");
process.exit(failed ? 1 : 0);
