// v71: augimo įrankiai serveryje - atskiras modulis (shop.js kviečia jį keliose vietose, kad pats shop.js keistųsi mažai).
// Nustatymai - settings.data.growth.markets[<rinka>].tools / ids (administravime Rinkodara → Augimo įrankiai, 23-growth.js);
// rinka - Stripe sesijos metadata.market (rinkų svetainės), kol jos nėra - „eu“ (vaidore.com).
//   checkoutExtras  apmokėjimo sesijai: Meta naršyklės id (tik su sutikimu), apleisto apmokėjimo atkūrimo nuoroda ir
//                   Stripe sutikimo gauti pasiūlymus langelis (recovery)
//   purchase        Meta Conversions API „Purchase“ (capi) - tas pats event_id kaip naršyklės pikselio (Stripe sesija),
//                   todėl Meta nesuskaičiuoja dukart; tik jei pirkėjas naršyklėje sutiko su rinkodaros slapukais
//   onExpired       Stripe „checkout.session.expired“: laiškas su nuoroda grįžti į tą patį apmokėjimą - tik jei pirkėjas
//                   Stripe lange pažymėjo sutikimą gauti pasiūlymus (promotions: opt_in) ir vėliau nepirko
//   cron            kas valandą (.github/workflows/growth-cron.yml): prašymas parašyti atsiliepimą (reviewAsk) ir
//                   priminimas papildyti (refill) - kiekvienas užsakymas gauna po vieną kartą (orders.review_mail_at,
//                   orders.refill_mail_at), atsisakiusiems (mail_optout, naujienlaiškio atsisakymas) - nesiunčiama
//   optout          atsisakymo nuoroda laiškuose („m.<el. paštas>.<parašas>“ - per naujienlaiškio puslapį)
//   welcomeHTML     sveikinimo nuolaidos kodas naujienlaiškio sveikinimo laiške (welcome)
//   status          administravimui: kurios paslaptys ir kas paskutinį kartą veikė (be pačių reikšmių)
const DEF = { reviewAsk: { days: 10 }, refill: { days: { "automobiliu-kvapai": 35, aliejai: 28, difuzoriai: 50, zvakes: 45, vaskai: 30, purskikliai: 40 } } };
const LIMIT = 40; // laiškų per vieną paleidimą (kiekvienai rūšiai)
const META_API = "v24.0";

export const GROWTH_TX = {
  lt: {
    recoverSubject: "Jūsų krepšelis vis dar laukia - {shop}",
    recoverBody: "Apmokėjimas liko nebaigtas. Viskas išsaugota - galite tęsti ten, kur sustojote:",
    recoverBtn: "Tęsti apmokėjimą",
    recoverNote: "Nuoroda galioja 30 dienų. Kainos ir likučiai patikrinami iš naujo.",
    reviewSubject: "Kaip jums patiko? - {shop}",
    reviewBody: "Ačiū, kad pirkote! Jūsų nuomonė padeda kitiems išsirinkti kvapą - užtruks minutę.",
    reviewBtn: "Parašyti atsiliepimą",
    refillSubject: "Laikas papildyti mėgstamą kvapą? - {shop}",
    refillBody: "Jūsų kvapas tikriausiai jau baigiasi. Papildykite vienu paspaudimu:",
    refillBtn: "Papildyti",
    welcomeCode: "Jūsų {offer} nuolaida pirmam užsakymui - įveskite kodą krepšelyje:",
    optout: "Nebenorite tokių laiškų?",
    optoutLink: "Atsisakyti"
  },
  en: {
    recoverSubject: "Your bag is still waiting - {shop}",
    recoverBody: "Your checkout wasn't finished. Everything is saved - pick up where you left off:",
    recoverBtn: "Continue checkout",
    recoverNote: "The link is valid for 30 days. Prices and stock are checked again.",
    reviewSubject: "How do you like it? - {shop}",
    reviewBody: "Thank you for your order! Your opinion helps others choose a scent - it takes a minute.",
    reviewBtn: "Write a review",
    refillSubject: "Time to refill your favourite scent? - {shop}",
    refillBody: "Your scent is probably running low. Refill in one tap:",
    refillBtn: "Refill",
    welcomeCode: "Your {offer} off your first order - enter the code in your bag:",
    optout: "Don't want these emails?",
    optoutLink: "Unsubscribe"
  },
  // v73: lenkų kalba (vaidore.pl)
  pl: {
    recoverSubject: "Twój koszyk wciąż czeka - {shop}",
    recoverBody: "Płatność nie została dokończona. Wszystko zapisaliśmy - możesz kontynuować tam, gdzie skończyłeś:",
    recoverBtn: "Dokończ płatność",
    recoverNote: "Link jest ważny 30 dni. Ceny i dostępność sprawdzimy ponownie.",
    reviewSubject: "Jak Ci się podoba? - {shop}",
    reviewBody: "Dziękujemy za zakupy! Twoja opinia pomoże innym wybrać zapach - zajmie to minutę.",
    reviewBtn: "Napisz opinię",
    refillSubject: "Czas uzupełnić ulubiony zapach? - {shop}",
    refillBody: "Twój zapach pewnie już się kończy. Uzupełnij jednym kliknięciem:",
    refillBtn: "Uzupełnij",
    welcomeCode: "Twój rabat {offer} na pierwsze zamówienie - wpisz kod w koszyku:",
    optout: "Nie chcesz otrzymywać takich wiadomości?",
    optoutLink: "Wypisz się"
  }
};
const gtx = (lang, k, vars) => String((GROWTH_TX[lang] || GROWTH_TX.lt)[k] ?? GROWTH_TX.lt[k] ?? k).replace(/\{(\w+)\}/g, (m, x) => (vars?.[x] ?? m));
const b64u = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = s => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
export async function sha256(v) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)));
}
async function hmac(key, v) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key || "vaidore"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(v));
  return btoa(String.fromCharCode(...new Uint8Array(sig).slice(0, 18))).replace(/\+/g, "-").replace(/\//g, "_");
}
export const growthOf = (S, market) => S?.growth?.markets?.[market || "eu"] || {};
export const growthTool = (S, market, id) => ({ ...(DEF[id] || {}), ...(growthOf(S, market).tools?.[id] || {}) });
const isOn = (S, market, id) => growthTool(S, market, id).on === true;
const marketsOf = S => Object.keys(S?.growth?.markets || {});
const DAY = 864e5;

export function createGrowth({ env, db, stripe, sendMail, wrapMail, btn, mailFoot, loadShop, siteUrl, linkOf, productPath, escHtml, eurTxt, langOf, json, secret }) {
  // v73: nuoroda kalba (lenkiškos - vaidore.pl); be linkOf (senesnis kvietimas) - SITE_URL
  const link = (lang, rel) => (linkOf ? linkOf(lang, rel) : `${siteUrl()}/${rel}`);
  // ── Apmokėjimas ──────────────────────────────────────
  function checkoutExtras({ S, body, params, metadata }) {
    const market = metadata.market || "eu";
    const tr = body?.track && typeof body.track === "object" ? body.track : null;
    if (isOn(S, market, "tags") && isOn(S, market, "capi") && tr?.consent === 1) {
      metadata.ad_consent = "1";
      const clip = v => String(v || "").replace(/[^\w.\-]/g, "").slice(0, 200);
      if (clip(tr.fbp)) metadata.fbp = clip(tr.fbp);
      if (clip(tr.fbc)) metadata.fbc = clip(tr.fbc);
    }
    if (isOn(S, market, "recovery")) {
      params.after_expiration = { recovery: { enabled: true, allow_promotion_codes: false } };
      params.consent_collection = { ...(params.consent_collection || {}), promotions: "auto" };
    }
  }

  // ── Meta Conversions API ─────────────────────────────
  async function purchase(s, order, S, req) {
    const m = s.metadata || {};
    const market = m.market || "eu";
    const pixel = String(growthOf(S, market).ids?.metaPixel || "").trim();
    if (!env.META_CAPI_TOKEN || !pixel || m.ad_consent !== "1" || !isOn(S, market, "capi") || !isOn(S, market, "tags")) return false;
    const email = String(order.email || "").trim().toLowerCase();
    const phone = String(order.phone || "").replace(/\D/g, "");
    const user = {
      ...(email ? { em: [await sha256(email)] } : {}),
      ...(phone ? { ph: [await sha256(phone)] } : {}),
      ...(m.country ? { country: [await sha256(String(m.country).toLowerCase())] } : {}),
      ...(m.user_id ? { external_id: [await sha256(m.user_id)] } : {}),
      ...(m.fbp ? { fbp: m.fbp } : {}),
      ...(m.fbc ? { fbc: m.fbc } : {})
    };
    const items = (order.items || []).map(i => ({ id: i.id, quantity: i.qty, item_price: (i.unit || 0) / 100 }));
    const payload = {
      data: [
        {
          event_name: "Purchase",
          event_time: Math.floor(Date.now() / 1000),
          event_id: s.id,
          action_source: "website",
          event_source_url: link(order.lang, { en: "en/thank-you", pl: "pl/dziekujemy" }[order.lang] || "aciu"),
          user_data: user,
          custom_data: { currency: String(s.currency || S.currency || "eur").toUpperCase(), value: (s.amount_total || 0) / 100, order_id: order.ref, content_type: "product", contents: items, num_items: items.reduce((n, i) => n + (i.quantity || 0), 0) }
        }
      ],
      ...(String(growthTool(S, market, "capi").test || "").trim() ? { test_event_code: String(growthTool(S, market, "capi").test).trim() } : {})
    };
    try {
      const r = await fetch(`https://graph.facebook.com/${env.META_API_VERSION || META_API}/${encodeURIComponent(pixel)}/events?access_token=${encodeURIComponent(env.META_CAPI_TOKEN)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000) // Meta nepasiekiama - užsakymo apdorojimas nelaukia
      });
      if (!r.ok) console.error("Meta CAPI", r.status, (await r.text().catch(() => "")).slice(0, 300));
      return r.ok;
    } catch (err) {
      console.error("Meta CAPI", err.message);
      return false;
    }
  }

  // ── Atsisakymas (laiškų nuoroda) ─────────────────────
  const optToken = async email => `m.${b64u(email)}.${await hmac(secret, `optout:${email}`)}`;
  const optUrl = async (email, lang) => {
    const t = encodeURIComponent(await optToken(email));
    return lang === "en" ? `${siteUrl()}/en/newsletter?unsubscribe=${t}` : lang === "pl" ? link("pl", `newsletter?wypisz=${t}`) : `${siteUrl()}/naujienlaiskis?atsisakyti=${t}`;
  };
  const optFoot = async (email, lang) =>
    `<p style="margin-top:28px;font-size:12px;color:#6b6b6b">${gtx(lang, "optout")} <a href="${await optUrl(email, lang)}" style="color:#6b6b6b">${gtx(lang, "optoutLink")}</a></p>`;
  async function optout(token) {
    const [, e, sig] = String(token).split(".");
    let email = "";
    try {
      email = unb64u(e || "").toLowerCase();
    } catch {
      /* netinkama nuoroda */
    }
    if (!/^[^\s@]+@[^\s@]+$/.test(email) || sig !== (await hmac(secret, `optout:${email}`))) return json(400, { error: "Bloga nuoroda" });
    await db("mail_optout", { method: "POST", body: { email }, prefer: "resolution=ignore-duplicates" });
    await db(`newsletter?email=ilike.${encodeURIComponent(email)}&unsubscribed_at=is.null`, { method: "PATCH", body: { unsubscribed_at: new Date().toISOString() } }).catch(() => null);
    return json(200, { ok: true, done: true });
  }
  async function blocked(email) {
    const e = String(email || "").toLowerCase();
    if (!e) return true;
    const [a, b] = await Promise.all([
      db(`mail_optout?email=eq.${encodeURIComponent(e)}&select=email`).catch(() => []),
      db(`newsletter?email=ilike.${encodeURIComponent(e)}&unsubscribed_at=not.is.null&select=id`).catch(() => [])
    ]);
    return !!(a?.length || b?.length);
  }

  // ── Apleistas apmokėjimas ────────────────────────────
  async function onExpired(obj) {
    const m = obj.metadata || {};
    const market = m.market || "eu";
    const { S } = await loadShop();
    const email = String(obj.customer_details?.email || obj.customer_email || "").toLowerCase();
    const url = obj.after_expiration?.recovery?.url;
    if (!isOn(S, market, "recovery") || obj.consent?.promotions !== "opt_in" || !email || !url) return { ok: true, mailed: false };
    if (await blocked(email)) return { ok: true, mailed: false, optout: true };
    // Vėliau nupirko (kita sesija) - nesiunčiame
    const since = new Date(((obj.created || 0) * 1000) || Date.now() - 2 * DAY).toISOString();
    const bought = await db(`orders?email=ilike.${encodeURIComponent(email)}&created_at=gte.${encodeURIComponent(since)}&select=id`).catch(() => []);
    if (bought?.length) return { ok: true, mailed: false, bought: true };
    const lang = langOf(m.lang);
    let rows = "";
    try {
      const li = await stripe(`checkout/sessions/${obj.id}/line_items?limit=10`);
      rows = (li?.data || []).map(l => `<li>${escHtml(l.description)}${l.quantity > 1 ? ` × ${l.quantity}` : ""} - ${eurTxt(l.amount_total || 0, lang)}</li>`).join("");
    } catch (err) {
      console.error("recover items", err.message);
    }
    const mailed = await sendMail({
      to: email,
      subject: gtx(lang, "recoverSubject", { shop: S.shop || "Vaidore" }),
      html: wrapMail(`<p>${gtx(lang, "recoverBody")}</p>${rows ? `<ul style="padding-left:18px">${rows}</ul>` : ""}${btn(url, gtx(lang, "recoverBtn"))}<p style="color:#6b6b6b;font-size:13px">${gtx(lang, "recoverNote")}</p>${mailFoot(S, lang)}${await optFoot(email, lang)}`, lang),
      idem: `vd-recover-${obj.id}`,
      replyTo: S.company?.email
    });
    return { ok: true, mailed };
  }

  // ── Kas valandą: atsiliepimai ir papildymas ──────────
  const PAID = "(paid,packed,shipped,delivered)";
  async function cron(req) {
    if (env.CRON_SECRET) {
      const k = req.headers.get("x-cron-key") || new URL(req.url).searchParams.get("key") || "";
      if (k !== env.CRON_SECRET) return json(403, { error: "Neteisingas raktas" });
    }
    if (!env.RESEND_API_KEY) return json(200, { ok: true, skipped: "RESEND_API_KEY" });
    const { S, BY_ID } = await loadShop();
    const res = { review: 0, refill: 0 };
    const now = Date.now();
    const iso = ms => encodeURIComponent(new Date(ms).toISOString());
    const markets = marketsOf(S);
    const on = id => markets.some(mk => isOn(S, mk, id));
    const marketOf = o => o.market || "eu";
    const prodLink = (lang, p, q = "") => `${link(lang, productPath(lang, p))}${q}`;
    const itemRow = (lang, p, label, href) =>
      `<tr><td style="padding:10px 0;border-bottom:1px solid #eee">${p.images?.[0] ? `<img src="${escHtml(new URL(p.images[0], `${siteUrl()}/`).href)}" alt="" width="56" height="56" style="border-radius:10px;object-fit:cover;vertical-align:middle" />` : ""}</td><td style="padding:10px 12px;border-bottom:1px solid #eee"><b>${escHtml((lang !== "lt" && p.i18n?.[lang]?.name) || p.name)}</b></td><td align="right" style="padding:10px 0;border-bottom:1px solid #eee"><a href="${href}" style="color:#000;font-weight:700">${label}</a></td></tr>`;
    const mark = (o, col) => db(`orders?id=eq.${o.id}`, { method: "PATCH", body: { [col]: new Date().toISOString() } });

    if (on("reviewAsk")) {
      const minDays = Math.min(...markets.filter(mk => isOn(S, mk, "reviewAsk")).map(mk => Number(growthTool(S, mk, "reviewAsk").days) || 10));
      const list =
        (await db(`orders?status=in.(shipped,delivered)&review_mail_at=is.null&shipped_at=lt.${iso(now - minDays * DAY)}&created_at=gt.${iso(now - 90 * DAY)}&select=*&order=created_at.asc&limit=${LIMIT}`).catch(err => {
          console.error("cron review", err.message);
          return [];
        })) || [];
      for (const o of list) {
        const mk = marketOf(o);
        const days = Number(growthTool(S, mk, "reviewAsk").days) || 10;
        if (!isOn(S, mk, "reviewAsk") || new Date(o.shipped_at).getTime() > now - days * DAY) continue;
        const lang = langOf(o.lang);
        const prods = [...new Set((o.items || []).map(i => i.id))].map(id => BY_ID.get(id)).filter(p => p && p.visible !== false).slice(0, 3);
        let ok = true;
        if (prods.length && o.email && !(await blocked(o.email))) {
          ok = await sendMail({
            to: o.email,
            subject: gtx(lang, "reviewSubject", { shop: S.shop || "Vaidore" }),
            html: wrapMail(
              `<p>${gtx(lang, "reviewBody")}</p><table cellpadding="0" cellspacing="0" style="width:100%;max-width:520px;border-collapse:collapse">${prods.map(p => itemRow(lang, p, gtx(lang, "reviewBtn"), prodLink(lang, p, "?atsiliepimas=1"))).join("")}</table>${btn(prodLink(lang, prods[0], "?atsiliepimas=1"), gtx(lang, "reviewBtn"))}${mailFoot(S, lang)}${await optFoot(o.email, lang)}`,
              lang
            ),
            idem: `vd-review-ask-${o.id}`,
            replyTo: S.company?.email
          });
          if (ok) res.review++;
        }
        if (ok) await mark(o, "review_mail_at");
      }
    }

    if (on("refill")) {
      const dayOf = (mk, ty) => Number(growthTool(S, mk, "refill").days?.[ty]) || 0;
      const all = markets.filter(mk => isOn(S, mk, "refill")).flatMap(mk => Object.values(growthTool(S, mk, "refill").days || {}).map(Number).filter(n => n > 0));
      const minDays = all.length ? Math.min(...all) : 28;
      const list =
        (await db(`orders?status=in.${PAID}&refill_mail_at=is.null&created_at=lt.${iso(now - minDays * DAY)}&created_at=gt.${iso(now - 150 * DAY)}&select=*&order=created_at.asc&limit=${LIMIT * 3}`).catch(err => {
          console.error("cron refill", err.message);
          return [];
        })) || [];
      let sent = 0;
      for (const o of list) {
        if (sent >= LIMIT) break;
        const mk = marketOf(o);
        if (!isOn(S, mk, "refill")) continue;
        const age = now - new Date(o.created_at).getTime();
        const due = [...new Set((o.items || []).map(i => i.id))]
          .map(id => BY_ID.get(id))
          .filter(p => p && p.visible !== false && (p.stock == null || p.stock > 0) && dayOf(mk, p.type) > 0 && age >= dayOf(mk, p.type) * DAY)
          .slice(0, 3);
        if (!due.length) continue;
        const lang = langOf(o.lang);
        let ok = true;
        if (o.email && !(await blocked(o.email))) {
          // Ar vėliau jau pirko tą patį? - nebeprimename
          const later = await db(`orders?email=ilike.${encodeURIComponent(o.email)}&created_at=gt.${encodeURIComponent(o.created_at)}&status=in.${PAID}&select=product_ids`).catch(() => []);
          const again = new Set((later || []).flatMap(x => x.product_ids || []));
          const left = due.filter(p => !again.has(p.id));
          if (left.length) {
            ok = await sendMail({
              to: o.email,
              subject: gtx(lang, "refillSubject", { shop: S.shop || "Vaidore" }),
              html: wrapMail(
                `<p>${gtx(lang, "refillBody")}</p><table cellpadding="0" cellspacing="0" style="width:100%;max-width:520px;border-collapse:collapse">${left.map(p => itemRow(lang, p, gtx(lang, "refillBtn"), prodLink(lang, p))).join("")}</table>${btn(prodLink(lang, left[0]), gtx(lang, "refillBtn"))}${mailFoot(S, lang)}${await optFoot(o.email, lang)}`,
                lang
              ),
              idem: `vd-refill-${o.id}`,
              replyTo: S.company?.email
            });
            if (ok) {
              res.refill++;
              sent++;
            }
          }
        }
        if (ok) await mark(o, "refill_mail_at");
      }
    }
    await db("growth_runs", { method: "POST", body: { result: res } }).catch(() => null);
    return json(200, { ok: true, ...res });
  }

  // ── Naujienlaiškio sveikinimo laiškas: nuolaidos kodas (iš nuolaidų lentelės - kodai viešai nematomi) ──
  async function welcomeHTML(S, lang, market) {
    const w = growthTool(S, market || "eu", "welcome");
    if (w.on !== true || !w.promo) return "";
    const [pr] = (await db(`promotions?id=eq.${encodeURIComponent(w.promo)}&select=code,on,ends_at`).catch(() => [])) || [];
    const code = String(pr?.code || "").trim().toUpperCase();
    if (!code || pr.on === false || (pr.ends_at && new Date(pr.ends_at).getTime() < Date.now())) return "";
    const offer = Number(w.pct) > 0 ? (lang === "lt" ? `${Math.round(w.pct)} %` : `${Math.round(w.pct)}%`) : Number(w.eur) > 0 ? eurTxt(Math.round(w.eur * 100), lang) : "";
    return `<p>${gtx(lang, "welcomeCode", { offer })}</p><p style="margin:14px 0 20px"><span style="display:inline-block;padding:10px 18px;border:1px dashed #000;border-radius:10px;font-weight:700;letter-spacing:0.08em">${escHtml(code)}</span></p>`;
  }

  // ── Administravimui: kas paruošta serveryje ──────────
  async function status() {
    const [last] = (await db("growth_runs?select=created_at,result&order=created_at.desc&limit=1").catch(() => [])) || [];
    return { resend: !!env.RESEND_API_KEY, capi: !!env.META_CAPI_TOKEN, cronKey: !!env.CRON_SECRET, cron: last || null };
  }

  return { checkoutExtras, purchase, onExpired, cron, optout, welcomeHTML, status };
}
