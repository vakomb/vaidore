// v33: adresų vertimas - vienas šaltinis programėlei (window.VAIDORE_L10N, tools/build.mjs) ir surinkimui (tools/i18n.mjs).
// Programėlė viduje visada naudoja lietuviškus kelius („kvepalai/rasa?tipas=zvakes#pristatymas“); kitose kalbose jie
// verčiami tik ties adreso riba („en/perfumes/rasa?type=candles#delivery“, „pl/perfumy/rasa?typ=swiece#dostawa“).
// Žemėlapis - src/i18n/routes.json: anglų kalba - viršutiniai raktai (paths, sub, params, hash), kitos kalbos (v73: pl) -
// to paties pavidalo objektas po kalbos kodu ({ "pl": { paths, sub, params, hash } }).
function makeL10n(R) {
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o || {}, k);
  const inv = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [v, k]));
  const VAL = R.paramValues || {};
  const STATIC = R.static || [];
  // Kalbos su savo adresais (vidinė - lietuvių, be priešdėlio): en - visada, kitos - jei žemėlapis yra routes.json
  const FOREIGN = ["en", ...Object.keys(R).filter(k => /^[a-z]{2}$/.test(k) && k !== "en" && k !== "lt" && R[k] && R[k].paths)];
  const ALL = ["lt", ...FOREIGN];
  const MAPS = {};
  for (const l of FOREIGN) {
    const src = l === "en" ? R : R[l];
    const P = src.paths || {};
    const SUB = src.sub || {};
    MAPS[l] = {
      P,
      PI: inv(P),
      SUB,
      SUBI: Object.fromEntries(Object.entries(SUB).map(([k, o]) => [P[k], inv(o)])),
      Q: src.params || {},
      QI: inv(src.params || {}),
      H: src.hash || {},
      HI: inv(src.hash || {})
    };
  }
  const split = rel => {
    const m = String(rel == null ? "" : rel).match(/^([^?#]*)(\?[^#]*)?(#.*)?$/) || [];
    return [m[1] || "", m[2] || "", m[3] || ""];
  };
  const clean = p => p.replace(/^\.(\/|$)/, "").replace(/^\/+|\/+$/g, "");
  const query = (q, M, toX) => {
    if (!q || q === "?") return q;
    const out = new URLSearchParams();
    for (const [k, v] of new URLSearchParams(q)) {
      const ltKey = toX ? k : has(M.QI, k) ? M.QI[k] : k;
      const key = toX ? (has(M.Q, k) ? M.Q[k] : k) : ltKey;
      const val = VAL[ltKey] === "paths" ? (toX ? (has(M.P, v) ? M.P[v] : v) : has(M.PI, v) ? M.PI[v] : v) : v;
      out.append(key, val);
    }
    const s = out.toString();
    return s ? `?${s}` : "";
  };
  const hash = (h, map) => (h && h.length > 1 ? `#${has(map, h.slice(1)) ? map[h.slice(1)] : h.slice(1)}` : h);
  const PRE = new RegExp(`^(?:\\.\\/)?(${FOREIGN.join("|")})(?:\\/|$|(?=[?#]))`);
  // Kokios kalbos failo kelias („en/…“, „pl/…“ - ta kalba, kita - lietuvių)
  const relLang = rel => (String(rel || "").match(PRE) || [])[1] || "lt";
  const isEn = rel => relLang(rel) === "en";
  // Vidinis (LT) santykinis adresas → kalbos lang failo kelias („en/perfumes/rasa“). Ne maršrutas (failas, administravimas) - nekeičiamas.
  function toRel(rel, lang) {
    if (lang === "lt" || !MAPS[lang]) return rel;
    if (relLang(rel) !== "lt") return relLang(rel) === lang ? rel : toRel(fromRel(rel), lang);
    const M = MAPS[lang];
    const [p0, q, h] = split(rel);
    const p = clean(p0);
    const seg = p ? p.split("/") : [];
    if (seg.length && !has(M.P, seg[0])) return rel;
    if (seg.length && STATIC.includes(seg[0]) && !R.enStatic) return rel;
    const out = seg.map((s, i) => (i === 0 ? M.P[s] : i === 1 && has(M.SUB[seg[0]], s) ? M.SUB[seg[0]][s] : s));
    return [lang, ...out].join("/") + query(q, M, true) + hash(h, M.H);
  }
  // Kalbos failo kelias („en/…“, „pl/…“) → vidinis (LT). Be kalbos priešdėlio - nekeičiamas.
  function fromRel(rel) {
    const lang = relLang(rel);
    if (lang === "lt") return rel;
    const M = MAPS[lang];
    const [p0, q, h] = split(rel);
    const seg = clean(p0).split("/").slice(1);
    if (seg[seg.length - 1] === "index") seg.pop();
    const first = seg[0];
    const out = seg.map((s, i) => (i === 0 ? (has(M.PI, s) ? M.PI[s] : s) : i === 1 && has(M.SUBI[first], s) ? M.SUBI[first][s] : s));
    return out.join("/") + query(q, M, false) + hash(h, M.HI);
  }
  const enRel = rel => toRel(rel, "en");
  const ltRel = rel => fromRel(rel);
  // v71 (rinkos): rinkos numatytoji kalba (def) - be priešdėlio, kitos - su priešdėliu („lt/…“, „en/…“, „pl/…“).
  // vaidore.lt (def lt): „zvakes/x“, „en/candles/x“; vaidore.com (def en): „candles/x“, „lt/zvakes/x“; vaidore.pl (def pl):
  // „swiece/x“, „en/candles/x“. Failų išdėstymas surinkime: LT - šaknyje, kitos kalbos - „<kalba>/“; viešą adresą į failą
  // verčia middleware.js.
  const LANG_SEG = new RegExp(`^(?:\\.\\/)?(${ALL.join("|")})(?:\\/|$|(?=[?#]))`);
  const isRoute = rel => {
    const p = clean(split(rel)[0]);
    return !p || has(MAPS.en.P, p.split("/")[0]);
  };
  // Vidinis (LT) adresas → viešas adresas kalba lang rinkoje, kurios numatytoji kalba def. Kartojant - nesikeičia
  function pubRel(rel, lang, def = "lt") {
    rel = String(rel == null ? "" : rel);
    const own = relLang(rel);
    if (own !== "lt") {
      if (own !== lang) return pubRel(fromRel(rel), lang, def);
      if (def !== own) return rel;
      const [p, q, h] = split(rel);
      return clean(p).replace(new RegExp(`^${own}(\\/|$)`), "") + q + h;
    }
    if (!isRoute(rel)) return rel;
    if (lang !== "lt" && MAPS[lang]) return pubRel(toRel(rel, lang), lang, def);
    if (def === "lt") return rel;
    const [p, q, h] = split(rel);
    const c = clean(p);
    return (c ? `lt/${c}` : "lt") + q + h;
  }
  // Viešas adresas → { lang, rel: vidinis (LT) adresas, file: failo kelias surinkime („en/candles/x“, „pl/swiece/x“ arba „zvakes/x“) }
  function fromPub(pub, def = "lt") {
    const [p0, q, h] = split(pub);
    let p = clean(p0);
    let lang = ALL.includes(def) ? def : "lt";
    const m = p.match(LANG_SEG);
    if (m) {
      lang = m[1];
      p = p.slice(m[1].length).replace(/^\/+/, "");
    }
    const file = lang === "lt" ? p : p ? `${lang}/${p}` : lang;
    return { lang, rel: lang === "lt" ? p + q + h : fromRel(file + q + h), file };
  }
  return { enRel, ltRel, toRel, fromRel, isEn, relLang, pubRel, fromPub, isRoute, LANG_SEG, LANGS: ALL };
}
