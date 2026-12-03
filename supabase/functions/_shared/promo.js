// Nuolaidų variklis (v40) - VIENAS šaltinis parduotuvei ir serveriui:
//   - serveris (supabase/functions/_shared/shop.js - checkout) jį importuoja ir perskaičiuoja kainas pats;
//   - programėlė gauna tą patį kodą surinkimo metu (tools/build.mjs: „export “ pašalinamas, įdedamas į bendrą scope).
// Grynas JS: be importų, be DOM, be laiko zonų - tik skaičiai centais.
//
// Nuolaida (lentelė promotions, migracija 20261201100000_promotions.sql):
//   { id, on, kind, name, label, code, min_total, starts_at, ends_at, usage_limit, used, stack, sort, rule, i18n }
// kind:
//   tiers   - pakopos pagal kiekį: rule { target, group: "scent" | "", distinct: "product" | "scent" | "", tiers: [{ n, pct }] }
//             Kvapo rinkinys - group "scent", distinct "product" (2 skirtingos to paties kvapo formos -5 %, 3 - -10 %…);
//             „3 skirtingų kvapų žvakės -15 %“ - target { types: ["zvakes"] }, distinct "scent", tiers [{ n: 3, pct: 15 }].
//   bundle  - grupės po N (kartojasi): rule { target, n, distinct, reward: "free" | "pct" | "amount" | "price", value }
//             „Perki 3 - pigiausia nemokamai“, „Bet kurie 3 vaškai už 12 €“, „2 žvakės - 5 € pigiau“.
//   percent - % nuolaida tinkamoms prekėms: rule { target, pct, minQty }
//   amount  - € nuolaida (paskirstoma tinkamoms prekėms proporcingai): rule { target, amount, minQty }
//   gift    - dovana prie pirkinio: rule { needs: ["zvakes", "difuzoriai"], choices: { types: ["aliejai"], products: [] }, qty: 1 }
//             dovanos eilutę krepšelyje pasirenka pirkėjas (eilutė su gift: <nuolaidos id>), variklis ją patikrina.
//   ship    - nemokamas pristatymas: rule { target, setMin } (+ min_total)
//             setMin (v68, „Rinkinio pristatymas“) - tik kai krepšelyje yra kvapo rinkinys: bent setMin skirtingų to paties
//             kvapo gaminių (pvz. 3 - žvakė, difuzorius ir purškiklis JADORE); 0 - bet koks krepšelis.
// target: { types: [], scents: [], products: [], cats: [], exclude: [] } - tuščia = visos prekės.
// Kiekviena prekė gauna daugiausia vieną nesumuojamą nuolaidą (pirkėjui naudingiausią); stack: true - taikoma papildomai
// (po kitų nuolaidų, pvz. nuolaidos kodas). min_total - krepšelio suma (prieš nuolaidas), €.

export const PROMO_KINDS = ["tiers", "bundle", "percent", "amount", "gift", "ship"];
const pArr = v => (Array.isArray(v) ? v.filter(x => x != null && x !== "").map(String) : []);
const pNum = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const pCents = v => Math.round(pNum(v) * 100);
export const promoCode = v =>
  String(v || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "")
    .slice(0, 40);

// Nuolaida iš bazės eilutės → vienodas pavidalas
export function normPromo(r) {
  if (!r || !PROMO_KINDS.includes(r.kind)) return null;
  const rule = r.rule && typeof r.rule === "object" ? r.rule : {};
  const t = rule.target || {};
  const tiers = (Array.isArray(rule.tiers) ? rule.tiers : [])
    .map(x => ({ n: Math.max(1, Math.round(pNum(x?.n))), pct: Math.min(100, Math.max(0, pNum(x?.pct))) }))
    .filter(x => x.n >= 1 && x.pct > 0)
    .sort((a, b) => a.n - b.n);
  return {
    id: String(r.id),
    on: r.on !== false,
    kind: r.kind,
    name: String(r.name || ""),
    label: String(r.label || ""),
    code: promoCode(r.code) || "",
    min: Math.max(0, pNum(r.min_total)),
    starts: r.starts_at ? Date.parse(r.starts_at) || 0 : 0,
    ends: r.ends_at ? Date.parse(r.ends_at) || 0 : 0,
    limit: r.usage_limit == null || r.usage_limit === "" ? null : Math.max(0, Math.round(pNum(r.usage_limit))),
    used: Math.max(0, Math.round(pNum(r.used))),
    stack: !!r.stack,
    sort: pNum(r.sort),
    i18n: r.i18n && typeof r.i18n === "object" ? r.i18n : {},
    rule: {
      target: { types: pArr(t.types), scents: pArr(t.scents), products: pArr(t.products), cats: pArr(t.cats), exclude: pArr(t.exclude) },
      group: rule.group === "scent" ? "scent" : "",
      distinct: ["product", "scent"].includes(rule.distinct) ? rule.distinct : "",
      tiers,
      n: Math.max(2, Math.round(pNum(rule.n, 2))),
      reward: ["free", "pct", "amount", "price"].includes(rule.reward) ? rule.reward : "free",
      value: Math.max(0, pNum(rule.value)),
      pct: Math.min(100, Math.max(0, pNum(rule.pct))),
      amount: Math.max(0, pNum(rule.amount)),
      minQty: Math.max(0, Math.round(pNum(rule.minQty))),
      needs: pArr(rule.needs),
      choices: { types: pArr(rule.choices?.types), products: pArr(rule.choices?.products) },
      qty: Math.max(1, Math.round(pNum(rule.qty, 1))),
      setMin: Math.max(0, Math.round(pNum(rule.setMin)))
    }
  };
}

// Ar nuolaida galioja dabar (įjungta, datos, panaudojimų riba). Kodo nuolaida - tik su teisingu kodu.
export function promoLive(p, { now = Date.now(), codes = [] } = {}) {
  if (!p || !p.on) return false;
  if (p.starts && now < p.starts) return false;
  if (p.ends && now > p.ends) return false;
  if (p.limit != null && p.used >= p.limit) return false;
  if (p.code && !codes.map(promoCode).includes(p.code)) return false;
  return true;
}

export function targetHit(t, u) {
  if (!t) return true;
  if (t.exclude?.includes(u.id)) return false;
  if (t.products?.length && !t.products.includes(u.id)) return false;
  if (t.types?.length && !t.types.includes(u.type)) return false;
  if (t.scents?.length && !t.scents.includes(u.scent || "")) return false;
  if (t.cats?.length && !(u.cats || []).some(c => t.cats.includes(c))) return false;
  return true;
}
const pctOf = (price, pct) => Math.round((price * pct) / 100);
// Suma paskirstoma kainoms proporcingai (centais, likutis - brangiausioms)
function pSpread(total, prices) {
  const sum = prices.reduce((a, b) => a + b, 0);
  total = Math.min(Math.max(0, Math.round(total)), sum);
  if (!sum || !total) return prices.map(() => 0);
  const out = prices.map(p => Math.floor((p * total) / sum));
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = prices.map((p, i) => i).sort((a, b) => prices[b] - prices[a]);
  for (let k = 0; left > 0 && k < order.length * 2; k++) {
    const i = order[k % order.length];
    if (out[i] < prices[i]) {
      out[i]++;
      left--;
    }
  }
  return out;
}
// Pakopa pagal kiekį (didžiausia pasiekta)
export const tierFor = (p, n) => (p?.rule?.tiers || []).filter(x => x.n <= n).pop() || null;
export const nextTier = (p, n) => (p?.rule?.tiers || []).find(x => x.n > n) || null;

// Vienas nesumuojamos nuolaidos įvertinimas laisvoms prekėms: { total, claims: Map(vieneto nr. → centai) }
function evalPromo(p, units, free) {
  const r = p.rule;
  const pool = free.filter(i => targetHit(r.target, units[i]));
  const claims = new Map();
  if (!pool.length) return { total: 0, claims };
  const price = i => units[i].left;
  if (p.kind === "tiers") {
    const groups = new Map();
    for (const i of pool) {
      const g = r.group === "scent" ? units[i].scent || "" : "*";
      if (r.group === "scent" && !g) continue; // rinkiniui - tik prekės su bendru kvapu
      (groups.get(g) || groups.set(g, []).get(g)).push(i);
    }
    for (const list of groups.values()) {
      // distinct: kiekvienam skirtingam raktui - vienas (brangiausias) vienetas
      let pick = list;
      if (r.distinct) {
        const seen = new Map();
        for (const i of [...list].sort((a, b) => price(b) - price(a))) {
          const k = r.distinct === "scent" ? units[i].scent || units[i].id : units[i].id;
          if (!seen.has(k)) seen.set(k, i);
        }
        pick = [...seen.values()];
      }
      const tier = tierFor(p, pick.length);
      if (!tier) continue;
      for (const i of pick) claims.set(i, pctOf(price(i), tier.pct));
    }
  } else if (p.kind === "bundle") {
    const left = [...pool].sort((a, b) => price(b) - price(a));
    for (;;) {
      const g = [];
      const keys = new Set();
      for (const i of left) {
        const k = r.distinct === "scent" ? units[i].scent || units[i].id : r.distinct === "product" ? units[i].id : i;
        if (keys.has(k)) continue;
        keys.add(k);
        g.push(i);
        if (g.length === r.n) break;
      }
      if (g.length < r.n) break;
      for (const i of g) left.splice(left.indexOf(i), 1);
      const prices = g.map(price);
      const sum = prices.reduce((a, b) => a + b, 0);
      let parts;
      if (r.reward === "free") parts = g.map((i, k) => (k === g.length - 1 ? prices[k] : 0));
      else if (r.reward === "pct") parts = prices.map(x => pctOf(x, r.value));
      else if (r.reward === "amount") parts = pSpread(pCents(r.value), prices);
      else parts = pSpread(Math.max(0, sum - pCents(r.value)), prices);
      g.forEach((i, k) => claims.set(i, parts[k]));
    }
  } else if (p.kind === "percent") {
    if (pool.length >= Math.max(1, r.minQty)) for (const i of pool) claims.set(i, pctOf(price(i), r.pct));
  } else if (p.kind === "amount") {
    if (pool.length >= Math.max(1, r.minQty)) {
      const parts = pSpread(pCents(r.amount), pool.map(price));
      pool.forEach((i, k) => claims.set(i, parts[k]));
    }
  }
  let total = 0;
  for (const [i, c] of claims) {
    const v = Math.min(Math.max(0, c), price(i));
    claims.set(i, v);
    total += v;
  }
  return { total, claims };
}

// v68: kvapo rinkiniai krepšelyje - kvapas → skirtingų jo gaminių skaičius (dovanos neskaičiuojamos)
function pSetSizes(units, idx, target) {
  const by = new Map();
  for (const i of idx) {
    const u = units[i];
    if (!u.scent || !targetHit(target, u)) continue;
    (by.get(u.scent) || by.set(u.scent, new Set()).get(u.scent)).add(u.id);
  }
  return new Map([...by].map(([k, v]) => [k, v.size]));
}

// Krepšelio kainos su nuolaidomis.
//   lines: [{ key, id, qty, price (centai už vnt.), type, scent, cats, gift (nuolaidos id - dovanos eilutė) }]
//   promos: normPromo() sąrašas; opts: { codes: ["ZIEMA10"], now }
// Grąžina { lines: [{ key, qty, price, units: [centai po nuolaidos…], total, disc, promos: [id] }], subtotal, discount, total,
//   applied: [{ id, kind, amount }], freeShip, gifts: [{ id, ok, qty, used, choices }], badGifts: [key], hints: [...] }
export function priceCart(lines, promos, opts = {}) {
  const now = opts.now ?? Date.now();
  const codes = (opts.codes || []).map(promoCode).filter(Boolean);
  const live = (promos || []).filter(p => promoLive(p, { now, codes })).sort((a, b) => a.sort - b.sort);
  const units = [];
  for (const l of lines || []) {
    const qty = Math.max(0, Math.round(pNum(l.qty)));
    for (let k = 0; k < qty; k++) units.push({ key: l.key, id: String(l.id), type: l.type || "", scent: l.scent || "", cats: l.cats || [], gift: l.gift || "", price: Math.round(pNum(l.price)), left: Math.round(pNum(l.price)), by: [] });
  }
  const subtotal = units.reduce((s, u) => s + u.price, 0);
  const shop = units.map((u, i) => i).filter(i => !units[i].gift); // dovanos nedalyvauja kitose nuolaidose
  const shopTotal = shop.reduce((s, i) => s + units[i].price, 0);
  const minOk = p => shopTotal >= pCents(p.min);
  const applied = new Map();
  const add = (p, i, c) => {
    if (!c) return;
    units[i].left -= c;
    units[i].by.push(p.id);
    const a = applied.get(p.id) || { id: p.id, kind: p.kind, amount: 0 };
    a.amount += c;
    applied.set(p.id, a);
  };

  // 1. Nesumuojamos nuolaidos: godžiai - kiekvieną kartą ta, kuri duoda daugiausia, ir jos prekės užimamos
  let cand = live.filter(p => !p.stack && ["tiers", "bundle", "percent", "amount"].includes(p.kind) && minOk(p));
  let free = [...shop];
  while (cand.length && free.length) {
    let best = null;
    for (const p of cand) {
      const e = evalPromo(p, units, free);
      if (e.total > 0 && (!best || e.total > best.e.total)) best = { p, e };
    }
    if (!best) break;
    for (const [i, c] of best.e.claims) add(best.p, i, c);
    free = free.filter(i => !best.e.claims.has(i));
    cand = cand.filter(p => p !== best.p);
  }
  // 2. Sumuojamos (pvz. kodas) - nuo likusios kainos, visoms tinkamoms prekėms
  for (const p of live.filter(p => p.stack && ["tiers", "bundle", "percent", "amount"].includes(p.kind) && minOk(p))) {
    const e = evalPromo(p, units, shop);
    for (const [i, c] of e.claims) add(p, i, c);
  }
  // 3. Dovanos
  const gifts = [];
  const badGifts = new Set();
  for (const p of live.filter(p => p.kind === "gift")) {
    const r = p.rule;
    const have = new Set(shop.filter(i => targetHit(r.target, units[i])).map(i => units[i].type));
    const ok = minOk(p) && r.needs.every(tp => have.has(tp)) && (r.needs.length > 0 || shop.some(i => targetHit(r.target, units[i])));
    const choice = u => (r.choices.products.length ? r.choices.products.includes(u.id) : true) && (r.choices.types.length ? r.choices.types.includes(u.type) : true);
    const mine = units.map((u, i) => i).filter(i => units[i].gift === p.id);
    let used = 0;
    for (const i of mine) {
      if (ok && used < r.qty && choice(units[i])) {
        add(p, i, units[i].left);
        used++;
      } else badGifts.add(units[i].key);
    }
    gifts.push({ id: p.id, ok, qty: r.qty, used, missing: r.needs.filter(tp => !have.has(tp)), left: Math.max(0, pCents(p.min) - shopTotal) });
  }
  // Dovanų eilutės be galiojančios dovanos nuolaidos - netinkamos (serveris jų neįtraukia)
  for (const u of units) if (u.gift && !live.some(p => p.kind === "gift" && p.id === u.gift)) badGifts.add(u.key);
  // 4. Nemokamas pristatymas (v68: setMin - tik su kvapo rinkiniu)
  let freeShip = false;
  for (const p of live.filter(p => p.kind === "ship")) {
    const setOk = !p.rule.setMin || Math.max(0, ...pSetSizes(units, shop, p.rule.target).values()) >= p.rule.setMin;
    if (minOk(p) && setOk && shop.some(i => targetHit(p.rule.target, units[i]))) {
      freeShip = true;
      applied.set(p.id, { id: p.id, kind: p.kind, amount: 0 });
    }
  }
  // Patarimai pirkėjui: kiek trūksta iki kitos pakopos / dovanos
  const hints = [];
  for (const p of live.filter(p => p.kind === "tiers" && minOk(p))) {
    const r = p.rule;
    const groups = new Map();
    for (const i of shop) {
      const u = units[i];
      if (!targetHit(r.target, u)) continue;
      const g = r.group === "scent" ? u.scent : "*";
      if (r.group === "scent" && !g) continue;
      const k = r.distinct === "scent" ? u.scent || u.id : r.distinct === "product" ? u.id : `${u.key}#${i}`;
      (groups.get(g) || groups.set(g, new Set()).get(g)).add(k);
    }
    for (const [g, set] of groups) {
      const nx = nextTier(p, set.size);
      if (nx && nx.n - set.size <= 2) hints.push({ id: p.id, kind: "tiers", group: g === "*" ? "" : g, have: set.size, need: nx.n - set.size, pct: nx.pct, now: tierFor(p, set.size)?.pct || 0 });
    }
  }
  // v68: iki nemokamo pristatymo rinkiniui trūksta 1-2 to paties kvapo gaminių
  if (!freeShip)
    for (const p of live.filter(p => p.kind === "ship" && p.rule.setMin && minOk(p)))
      for (const [g, n] of pSetSizes(units, shop, p.rule.target)) if (n < p.rule.setMin && p.rule.setMin - n <= 2) hints.push({ id: p.id, kind: "shipSet", group: g, have: n, need: p.rule.setMin - n });
  for (const gft of gifts) if (!gft.ok && gft.missing.length && gft.missing.length < (live.find(p => p.id === gft.id)?.rule.needs.length || 0)) hints.push({ id: gft.id, kind: "gift", missing: gft.missing });

  const out = (lines || []).map(l => {
    const us = units.filter(u => u.key === l.key);
    const total = us.reduce((s, u) => s + u.left, 0);
    return {
      key: l.key,
      qty: us.length,
      price: Math.round(pNum(l.price)),
      units: us.map(u => u.left),
      total,
      disc: us.reduce((s, u) => s + u.price - u.left, 0),
      promos: [...new Set(us.flatMap(u => u.by))]
    };
  });
  const discount = units.reduce((s, u) => s + u.price - u.left, 0);
  return { lines: out, subtotal, discount, total: subtotal - discount, applied: [...applied.values()], freeShip, gifts, badGifts: [...badGifts], hints };
}
