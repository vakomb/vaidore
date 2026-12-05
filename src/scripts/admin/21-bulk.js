// 21 - Masinis produktų redagavimas (v62): admin/masinis?ids=a,b,c arba admin/masinis?kategorija=<tipas> (visa kategorija).
// Atidaroma iš produktų sąrašo („Pasirinkti“ → pažymėti → „Redaguoti“, arba kategorija → „Redaguoti visus“).
//   • Viršuje - laukų juosta: kiekvienas redaguojamas dalykas - kapsulė (įjungta - juoda), „Laukai“ - visas sąrašas grupėmis.
//     Numatyta: Pavadinimas, Kaina, Likutis. Pasirinkimas išsaugomas (localStorage vaidore_admin_bulk_v1 ir
//     profiles.admin_prefs.bulk - tas pats kitą dieną ir kitame įrenginyje), kol jo nepakeičiate.
//   • „Keisti visiems“ - kiekvienam laukui (telefone - sąrašas virš produktų, kompiuteryje - stulpelio antraštėje „Visiems“):
//     kaina - akcija %, nauja kaina (ir sena) pagal talpą, ±%, be akcijos; likutis - nustatyti / pridėti / neribotas; tekstai -
//     pakeisti, rasti ir pakeisti, pridėti gale (EN - ir „Užpildyti automatiškai“); natos, kolekcijos, nuotraukos ir kt.
//     Pritaikius - pakeisti langeliai pažymimi, „Atšaukti“ grąžina.
//   • Produktai: kompiuteryje - lentelė (prilipusi antraštė ir pavadinimo stulpelis, Enter - žemyn), telefone - kortelės.
//   • „Išsaugoti (N)“ - tik pakeisti laukai, po 6 užklausas vienu metu; klaidos - prie produkto; po išsaugojimo - „Atšaukti“
//     (grąžina buvusias reikšmes) ir „Atnaujinti svetainę“.
const BULK_PREF_KEY = "vaidore_admin_bulk_v1";
const BULK_DEF = ["name", "price", "stock"];
const BULK_GROUPS = ["Pagrindiniai", "Tekstai", "Nuotraukos", "Priskyrimas", "Kita"];
const bk = { ids: [], orig: new Map(), work: new Map(), cats: new Map(), origCats: new Map(), allCats: [], fams: [], fields: [], errs: new Map(), last: null, seq: 0 };

const round2 = n => Math.round(n * 100) / 100;
// „,99“ kaina: 12,34 → 11,99; 12,60 → 12,99
const to99 = n => Math.max(0.99, Math.round(n) - 0.01);
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const sizeLabel = s => (s.unit === "vnt" ? "1 vnt." : `${s.ml} ${s.unit || "ml"}`);
const sizeKey = s => `${s.unit || "ml"}:${s.ml}`;
const isScented = p => AF_SCENTED.has(p.type || "kvepalai");
const isPerfume = p => (p.type || "kvepalai") === "kvepalai";
const pctOff = s => (s.was != null && Number(s.was) > Number(s.price) && Number(s.price) > 0 ? Math.round((1 - Number(s.price) / Number(s.was)) * 100) : 0);
const numOrNaN = v => (String(v).trim() === "" ? null : num(v));
const massIn = (name, label, { type = "text", ph = "", value = "", area = false, attrs = "" } = {}) =>
  `<label class="field axField${area ? " stack" : ""}"><span>${esc(label)}</span>${
    area
      ? `<textarea name="${name}" rows="4" placeholder="${esc(ph)}" ${attrs}>${esc(value)}</textarea>`
      : `<input name="${name}" type="${type}" value="${esc(value)}" placeholder="${esc(ph)}" ${type === "number" ? 'inputmode="decimal"' : ""} ${attrs} />`
  }</label>`;
const massSwitch = (name, label, on = false) => `<label class="axField axSwitchRow"><span>${esc(label)}</span><input type="checkbox" class="admSwitchInp" name="${name}"${attr(on, "checked")} /></label>`;
const massSelect = (name, label, opts, cur = "") =>
  `<label class="field axField"><span>${esc(label)}</span><select name="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}"${sel(String(v) === String(cur))}>${esc(l)}</option>`).join("")}</select></label>`;
const selectHTML = (opts, cur) => `<select data-bi="v">${opts.map(([v, l]) => `<option value="${esc(v)}"${sel(String(v) === String(cur))}>${esc(l)}</option>`).join("")}</select>`;

// ── Laukai ───────────────────────────────────────────
// k, label, group, ico, tone, hint; ok(p) - ar taikoma produktui; w - stulpelio plotis kompiuteryje; stack - telefone
// pavadinimas virš reikšmės; val(p) - palyginimui (kas pakeista); cols - stulpeliai duomenų bazėje; cell(p) - redaktorius;
// read(cell, p) - iš laukų į produktą; mass - „Keisti visiems“ (modes, form, apply, check, sum); check(p) - klaidos.
function textField(k, label, { get, set, col, group = "Tekstai", ok = () => true, long = false, max = 1500, ph = "", en = "", lang = "en", ico = "doc", tone = "blue", hint = "" }) {
  return {
    k,
    label,
    group,
    ico,
    tone,
    hint,
    ok,
    stack: long,
    w: long ? "minmax(300px, 2fr)" : "minmax(220px, 1.2fr)",
    cols: [col],
    val: p => get(p) || "",
    cell: p =>
      long
        ? `<textarea data-bi="v" rows="3" maxlength="${max}" placeholder="${esc(ph)}">${esc(get(p) || "")}</textarea>`
        : `<input data-bi="v" maxlength="${max}" value="${esc(get(p) || "")}" placeholder="${esc(ph)}" />`,
    read: (c, p) => set(p, $('[data-bi="v"]', c).value.trim()),
    mass: {
      sum: en ? "Pakeisti, rasti ir pakeisti, pridėti, automatiškai" : "Pakeisti, rasti ir pakeisti, pridėti gale",
      modes: [["set", "Pakeisti"], ["replace", "Rasti ir pakeisti"], ["append", "Pridėti gale"], ...(en ? [["auto", "Automatiškai"]] : [])],
      form: m =>
        m === "set"
          ? massIn("text", "Naujas tekstas", { area: long, ph: "Tuščia - laukas bus išvalytas" })
          : m === "replace"
            ? massIn("find", "Rasti", { ph: "Tekstas, kurį keisti" }) + massIn("to", "Pakeisti į", { ph: "Tuščia - pašalinti" })
            : m === "append"
              ? massIn("text", "Tekstas gale", { area: long })
              : `<p class="axRowNote">Užpildomi tik tušti EN laukai - iš lietuviškų laukų ir natų (kaip produkto formoje).</p>`,
      check: v => (v.mode === "replace" && !v.find ? "Įrašykite, ką rasti" : v.mode === "append" && !v.text.trim() ? "Įrašykite tekstą" : ""),
      apply: (p, v) => {
        const cur = get(p) || "";
        if (v.mode === "set") set(p, v.text.trim());
        if (v.mode === "replace") set(p, cur.replace(new RegExp(reEsc(v.find), "gi"), v.to).replace(/ {2,}/g, " ").trim());
        if (v.mode === "append") set(p, cur ? `${cur.trimEnd()} ${v.text.trim()}` : v.text.trim());
        if (v.mode === "auto" && !cur.trim()) set(p, (lang === "pl" ? plAutoOf(p) : enAutoOf(p))[en] || "");
      }
    }
  };
}
const enGetter = (key, lang = "en") => p => p.i18n?.[lang]?.[key] || "";
const enSetter = (key, lang = "en") => (p, v) => {
  const i18n = { ...(p.i18n || {}) };
  const en = { ...(i18n[lang] || {}) };
  if (v) en[key] = v;
  else delete en[key];
  if (Object.keys(en).length) i18n[lang] = en;
  else delete i18n[lang];
  p.i18n = i18n;
};
const enAutoOf = p =>
  enAutoFill({ type: p.type, name: p.name, tagline: p.tagline, conc: p.conc, gender: p.gender, top: p.notes?.top || [], heart: p.notes?.heart || [], base: p.notes?.base || [] });
const plAutoOf = p =>
  plAutoFill({ type: p.type, name: p.name, tagline: p.tagline, conc: p.conc, gender: p.gender, top: p.notes?.top || [], heart: p.notes?.heart || [], base: p.notes?.base || [] });
const selectField = (k, label, { col, opts, ok = () => true, group = "Priskyrimas", ico, tone, hint = "" }) => ({
  k,
  label,
  group,
  ico,
  tone,
  hint,
  ok,
  w: "minmax(170px, 1fr)",
  cols: [col],
  val: p => p[col] ?? "",
  cell: p => selectHTML(opts(), p[col]),
  read: (c, p) => (p[col] = $('[data-bi="v"]', c).value),
  mass: { sum: "Nustatyti visiems", form: () => massSelect("v", label, opts(), ""), apply: (p, v) => (p[col] = v.v) }
});
// Kategorija (tipas): talpų vienetai pagal tipą (g / vnt. / ml), be kvapo - unisex ir be bendro kvapo, ne kvepalams - be mėginuko
function retype(p, t) {
  if ((p.type || "kvepalai") === t) return;
  p.type = t;
  const unit = t === "zvakes" || t === "vaskai" ? "g" : AF_DEVICE.has(t) ? "vnt" : "ml";
  let sizes = (p.sizes || []).map(s => ({ ...s }));
  if (unit === "vnt") sizes = sizes.slice(0, 1).map(s => ({ ...s, ml: 1, unit: "vnt" }));
  else
    sizes = sizes.map(s => {
      const o = { ...s, ml: s.unit === "vnt" ? (unit === "g" ? 180 : 100) : s.ml };
      if (unit === "ml") delete o.unit;
      else o.unit = unit;
      return o;
    });
  p.sizes = sizes;
  if (!AF_SCENTED.has(t)) {
    p.gender = "unisex";
    if ("scent_id" in p) p.scent_id = null;
  }
  if (t !== "kvepalai") p.sample = 0;
}
const NOTE_TIERS = [
  ["top", "Viršutinės"],
  ["heart", "Širdies"],
  ["base", "Bazinės"]
];
const attrDefs = p => AF_ATTRS[p.type || "kvepalai"] || [];

const BULK_FIELDS = [
  {
    k: "name",
    label: "Pavadinimas",
    group: "Pagrindiniai",
    ico: "tag",
    tone: "purple",
    hint: "Rasti ir pakeisti, pridėti pradžioje ar gale",
    ok: () => true,
    cols: ["name"],
    val: p => p.name || "",
    read: (c, p) => (p.name = $('[data-bi="v"]', c).value.trim()),
    check: p => [!p.name ? "Įrašykite pavadinimą" : p.name.length > 60 ? "Pavadinimas - iki 60 ženklų" : ""],
    mass: {
      sum: "Rasti ir pakeisti, pridėti pradžioje ar gale",
      modes: [
        ["replace", "Rasti ir pakeisti"],
        ["prefix", "Pradžioje"],
        ["suffix", "Gale"]
      ],
      form: m => (m === "replace" ? massIn("find", "Rasti", { ph: "pvz. Kvapni žvakė" }) + massIn("to", "Pakeisti į", { ph: "Tuščia - pašalinti" }) : massIn("text", m === "prefix" ? "Tekstas pradžioje" : "Tekstas gale")),
      check: v => (v.mode === "replace" ? (!v.find ? "Įrašykite, ką rasti" : "") : !v.text.trim() ? "Įrašykite tekstą" : ""),
      apply: (p, v) => {
        const t = (v.text || "").trim();
        if (v.mode === "replace") p.name = p.name.replace(new RegExp(reEsc(v.find), "gi"), v.to).replace(/ {2,}/g, " ").trim();
        if (v.mode === "prefix" && !p.name.toLowerCase().startsWith(t.toLowerCase())) p.name = `${t} ${p.name}`;
        if (v.mode === "suffix" && !p.name.toLowerCase().endsWith(t.toLowerCase())) p.name = `${p.name} ${t}`;
      }
    }
  },
  {
    k: "price",
    label: "Kaina",
    group: "Pagrindiniai",
    ico: "percent",
    tone: "red",
    hint: "Nauja ir sena kaina, akcija %, ±%",
    ok: () => true,
    w: "minmax(270px, 1.3fr)",
    cols: ["sizes"],
    val: p => JSON.stringify(p.sizes || []),
    cell: p =>
      (p.sizes || []).length
        ? (p.sizes || [])
            .map(
              (s, i) =>
                `<div class="bkSize" data-si="${i}"><b>${esc(sizeLabel(s))}</b><label><span>Kaina</span><input data-bi="price" inputmode="decimal" value="${esc(dec(s.price ?? ""))}" placeholder="0,00" /></label><label><span>Sena</span><input data-bi="was" inputmode="decimal" value="${esc(
                  dec(s.was ?? "")
                )}" placeholder="-" /></label><i class="bkOff"${pctOff(s) ? "" : " hidden"}>-${pctOff(s)} %</i></div>`
            )
            .join("")
        : `<span class="bkNa">Nėra kainų - pridėkite produkto formoje</span>`,
    read: (c, p) => {
      p.sizes = (p.sizes || []).map((s, i) => {
        const row = $(`[data-si="${i}"]`, c);
        if (!row) return s;
        const o = { ...s, price: numOrNaN($('[data-bi="price"]', row).value) };
        const was = numOrNaN($('[data-bi="was"]', row).value);
        if (was == null) delete o.was;
        else o.was = was;
        const off = $(".bkOff", row);
        off.hidden = !pctOff(o);
        off.textContent = `-${pctOff(o)} %`;
        return o;
      });
    },
    check: p => {
      const s = p.sizes || [];
      return [
        !s.length ? "Nėra kainų" : "",
        s.some(x => !(x.price > 0)) ? "Kaina - daugiau nei 0 €" : "",
        s.some(x => x.was != null && !(x.was > x.price)) ? "Sena kaina turi būti didesnė už kainą (arba tuščia)" : ""
      ];
    },
    mass: {
      sum: "Akcija %, nauja kaina, ±%, be akcijos",
      modes: [
        ["sale", "Akcija %"],
        ["set", "Nauja kaina"],
        ["pct", "±%"],
        ["end", "Be akcijos"]
      ],
      form: (m, ctx) => {
        if (m === "sale") return `${massIn("pct", "Nuolaida, %", { type: "number", ph: "20", attrs: 'min="1" max="95"' })}${massSwitch("r99", "Baigti ,99")}`;
        if (m === "pct") return `${massIn("pct", "Pakeisti, %", { type: "number", ph: "+10 arba -10", attrs: 'min="-90" max="300"' })}${massSwitch("r99", "Baigti ,99")}`;
        if (m === "end") return `<p class="axRowNote">Kaina grąžinama į seną (įprastą), sena kaina pašalinama. Produktai be akcijos nekeičiami.</p>`;
        const keys = new Map();
        for (const p of ctx.targets) for (const s of p.sizes || []) keys.set(sizeKey(s), sizeLabel(s));
        return [...keys]
          .map(
            ([k, l]) =>
              `<div class="bkMassSize"><b>${esc(l)}</b><label><span>Kaina, €</span><input name="p:${esc(k)}" inputmode="decimal" placeholder="12,99" /></label><label><span>Sena, €</span><input name="w:${esc(k)}" inputmode="decimal" placeholder="-" /></label></div>`
          )
          .join("");
      },
      foot: m =>
        m === "sale"
          ? "Sena kaina - įprasta kaina (jei jau akcija - ta pati), nauja - su nuolaida."
          : m === "set"
            ? "Tuščia sena kaina - be akcijos. Tuščia talpa - nekeičiama."
            : m === "pct"
              ? "Pakeičiama ir kaina, ir sena kaina (jei yra)."
              : "",
      check: (v, ctx) => {
        if (v.mode === "sale") return v.pct > 0 && v.pct < 96 ? "" : "Nuolaida - nuo 1 iki 95 %";
        if (v.mode === "pct") return v.pct && v.pct > -91 && v.pct < 301 ? "" : "Pokytis - nuo -90 iki +300 %";
        if (v.mode === "set") {
          const ks = Object.keys(v).filter(k => k.startsWith("p:") && String(v[k]).trim());
          if (!ks.length) return "Įrašykite bent vieną kainą";
          if (ks.some(k => !(num(v[k]) > 0))) return "Kaina - daugiau nei 0 €";
          if (ks.some(k => String(v[`w:${k.slice(2)}`] || "").trim() && !(num(v[`w:${k.slice(2)}`]) > num(v[k])))) return "Sena kaina turi būti didesnė už kainą";
        }
        return "";
      },
      apply: (p, v) => {
        const r = n => (v.r99 ? to99(n) : round2(n));
        p.sizes = (p.sizes || []).map(s => {
          const o = { ...s };
          const reg = o.was != null && o.was > o.price ? o.was : o.price;
          if (v.mode === "sale" && reg > 0) {
            o.price = Math.min(r(reg * (1 - v.pct / 100)), round2(reg - 0.01));
            o.was = reg;
          }
          if (v.mode === "pct" && o.price > 0) {
            const f = 1 + v.pct / 100;
            o.price = r(o.price * f);
            if (o.was != null) o.was = r(o.was * f);
            if (o.was != null && !(o.was > o.price)) delete o.was;
          }
          if (v.mode === "end" && o.was != null && o.was > o.price) {
            o.price = o.was;
            delete o.was;
          }
          if (v.mode === "set") {
            const pr = String(v[`p:${sizeKey(s)}`] || "").trim();
            if (pr) {
              o.price = round2(num(pr));
              const w = String(v[`w:${sizeKey(s)}`] || "").trim();
              if (w) o.was = round2(num(w));
              else delete o.was;
            }
          }
          return o;
        });
      }
    }
  },
  {
    k: "stock",
    label: "Likutis",
    group: "Pagrindiniai",
    ico: "box",
    tone: "orange",
    hint: "Nustatyti, pridėti ar atimti, neribotas",
    ok: () => true,
    w: "minmax(150px, 0.6fr)",
    cols: ["stock"],
    val: p => (p.stock == null ? "" : String(p.stock)),
    cell: p =>
      `<span class="bkStep"><button type="button" data-bstep="-1" aria-label="Mažiau">${glyph("minus")}</button><input data-bi="v" type="number" inputmode="numeric" min="0" step="1" value="${p.stock ?? ""}" placeholder="∞" aria-label="Likutis" /><button type="button" data-bstep="1" aria-label="Daugiau">${glyph(
        "plus"
      )}</button></span>`,
    read: (c, p) => {
      const raw = $('[data-bi="v"]', c).value.trim();
      p.stock = raw === "" ? null : Number(raw);
    },
    check: p => [p.stock != null && !(Number.isInteger(p.stock) && p.stock >= 0) ? "Likutis - sveikas skaičius ≥ 0 (arba tuščia - neribotas)" : ""],
    mass: {
      sum: "Nustatyti, pridėti ar atimti, neribotas",
      modes: [
        ["set", "Nustatyti"],
        ["add", "Pridėti / atimti"],
        ["inf", "Neribotas"]
      ],
      form: m =>
        m === "set"
          ? massIn("n", "Likutis, vnt.", { type: "number", ph: "0", attrs: 'min="0" step="1"' })
          : m === "add"
            ? massIn("n", "Kiek pridėti, vnt.", { type: "number", ph: "+10 arba -2", attrs: 'step="1"' })
            : `<p class="axRowNote">Likutis neribojamas - prekė visada parduodama.</p>`,
      foot: m => (m === "add" ? "Neriboto likučio produktai nekeičiami; mažiau nei 0 - lieka 0." : m === "set" ? "0 - „Laikinai išparduota“ ir „Pranešti, kai bus“." : ""),
      check: v => (v.mode === "inf" ? "" : String(v.n).trim() === "" || !Number.isInteger(Number(v.n)) || (v.mode === "set" && Number(v.n) < 0) ? "Įrašykite sveiką skaičių" : ""),
      apply: (p, v) => {
        if (v.mode === "set") p.stock = Number(v.n);
        if (v.mode === "inf") p.stock = null;
        if (v.mode === "add" && p.stock != null) p.stock = Math.max(0, p.stock + Number(v.n));
      }
    }
  },
  {
    k: "visible",
    label: "Rodomas parduotuvėje",
    group: "Pagrindiniai",
    ico: "eye",
    tone: "green",
    hint: "Rodyti arba slėpti",
    ok: () => true,
    w: "minmax(120px, 0.5fr)",
    cols: ["visible"],
    val: p => p.visible !== false,
    cell: p => `<input type="checkbox" class="admSwitchInp" data-bi="v"${attr(p.visible !== false, "checked")} aria-label="Rodomas parduotuvėje" />`,
    read: (c, p) => (p.visible = $('[data-bi="v"]', c).checked),
    mass: {
      sum: "Rodyti arba slėpti",
      modes: [
        ["on", "Rodyti"],
        ["off", "Slėpti"]
      ],
      form: m => `<p class="axRowNote">${m === "on" ? "Produktai bus matomi parduotuvėje." : "Produktai bus paslėpti - parduotuvėje nematomi, nuorodos neveiks."}</p>`,
      apply: (p, v) => (p.visible = v.mode === "on")
    }
  },
  textField("tagline", "Trumpas aprašymas", { col: "tagline", get: p => p.tagline, set: (p, v) => (p.tagline = v), max: 90, hint: "Viena eilutė po pavadinimu" }),
  textField("description", "Aprašymas", { col: "description", get: p => p.description, set: (p, v) => (p.description = v), long: true, hint: "Pakeisti, rasti ir pakeisti, pridėti" }),
  textField("en_name", "Pavadinimas (EN)", { col: "i18n", get: enGetter("name"), set: enSetter("name"), max: 90, en: "name", ico: "globe", tone: "teal", hint: "Angliška parduotuvė" }),
  textField("en_tagline", "Trumpas aprašymas (EN)", { col: "i18n", get: enGetter("tagline"), set: enSetter("tagline"), max: 90, en: "tagline", ico: "globe", tone: "teal", hint: "Angliška parduotuvė" }),
  textField("en_description", "Aprašymas (EN)", { col: "i18n", get: enGetter("description"), set: enSetter("description"), long: true, en: "description", ico: "globe", tone: "teal", hint: "Angliška parduotuvė" }),
  // v73: lenkiška parduotuvė (vaidore.pl)
  textField("pl_name", "Pavadinimas (PL)", { col: "i18n", get: enGetter("name", "pl"), set: enSetter("name", "pl"), max: 90, en: "name", lang: "pl", ico: "globe", tone: "teal", hint: "Lenkiška parduotuvė" }),
  textField("pl_tagline", "Trumpas aprašymas (PL)", { col: "i18n", get: enGetter("tagline", "pl"), set: enSetter("tagline", "pl"), max: 90, en: "tagline", lang: "pl", ico: "globe", tone: "teal", hint: "Lenkiška parduotuvė" }),
  textField("pl_description", "Aprašymas (PL)", { col: "i18n", get: enGetter("description", "pl"), set: enSetter("description", "pl"), long: true, en: "description", lang: "pl", ico: "globe", tone: "teal", hint: "Lenkiška parduotuvė" }),
  textField("ingredients", "Sudėtis", {
    col: "ingredients",
    get: p => p.ingredients,
    set: (p, v) => (p.ingredients = v),
    long: true,
    ok: p => "ingredients" in p && !AF_DEVICE.has(p.type || "kvepalai"),
    ico: "leaf",
    tone: "green",
    hint: "INCI ar sudėties tekstas"
  }),
  {
    k: "images",
    label: "Nuotraukos",
    group: "Nuotraukos",
    ico: "image",
    tone: "orange",
    hint: "Įkelti, pašalinti, pagrindinė; viena visiems",
    ok: () => true,
    stack: true,
    w: "minmax(260px, 1.4fr)",
    cols: ["images"],
    val: p => JSON.stringify(p.images || []),
    cell: p =>
      `<div class="bkImgs">${(p.images || [])
        .map((src, i) => `<button type="button" class="bkImg" data-bk-img="${i}" aria-label="Nuotrauka ${i + 1}${i === 0 ? " (pagrindinė)" : ""}"><img ${VD.imgAttrs(src, "64px")} alt="" loading="lazy" />${i === 0 ? "<i>1</i>" : ""}</button>`)
        .join("")}<label class="bkImgAdd" title="Įkelti nuotraukas">${glyph("plus")}<input type="file" accept="image/*" multiple hidden data-bk-img-add /></label></div>`,
    read: () => {},
    mass: {
      sum: "Pridėti nuotrauką visiems (gale arba pagrindinę)",
      modes: [
        ["append", "Gale"],
        ["first", "Pagrindinė"],
        ["clear", "Pašalinti visas"]
      ],
      form: m =>
        m === "clear"
          ? `<p class="axRowNote">Bus pašalintos visos pažymėtų produktų nuotraukos (failai saugykloje lieka).</p>`
          : `<label class="axRow admUpload bkMassFile">${glyph("upload")}<span class="axRowTxt"><b class="axLink">Pasirinkti nuotraukas</b><small data-bk-files>Nepasirinkta</small></span><input type="file" name="files" accept="image/*" multiple hidden /></label>`,
      foot: m => (m === "first" ? "Įkelta nuotrauka taps pirma (pagrindine) visuose produktuose." : m === "append" ? "Įkeltos nuotraukos pridedamos kiekvieno produkto gale." : ""),
      check: v => (v.mode !== "clear" && !v.files?.length ? "Pasirinkite nuotrauką" : ""),
      prepare: async v => {
        if (v.mode !== "clear") v.urls = await uploadImages(v.files, "bendros", 1600, { product: true });
      },
      apply: (p, v) => {
        if (v.mode === "clear") p.images = [];
        if (v.mode === "append") p.images = [...(p.images || []), ...v.urls.filter(u => !(p.images || []).includes(u))];
        if (v.mode === "first") p.images = [...v.urls, ...(p.images || []).filter(u => !v.urls.includes(u))];
      }
    }
  },
  {
    k: "type",
    label: "Kategorija",
    group: "Priskyrimas",
    ico: "grid",
    tone: "indigo",
    hint: "Prekės tipas (žvakė, aliejus…)",
    ok: () => true,
    w: "minmax(180px, 1fr)",
    cols: ["type", "sizes", "gender", "scent_id", "sample"],
    val: p => p.type || "kvepalai",
    cell: p => selectHTML(VD.TYPES.map(t => [t.id, t.name]), p.type || "kvepalai"),
    read: (c, p) => retype(p, $('[data-bi="v"]', c).value),
    check: p => [isPerfume(p) && (p.sizes || []).some(s => !VD.BOTTLE_ML.includes(Number(s.ml)) || (s.unit && s.unit !== "ml")) ? "Kvepalams - tik 33 ml ir 100 ml talpos" : ""],
    mass: {
      sum: "Perkelti į kitą kategoriją",
      form: () => massSelect("v", "Kategorija", VD.TYPES.map(t => [t.id, t.name])),
      foot: () => "Talpų vienetai pritaikomi (g, ml, vnt.); kainos lieka.",
      apply: (p, v) => retype(p, v.v)
    }
  },
  {
    k: "cats",
    label: "Kolekcijos",
    group: "Priskyrimas",
    ico: "heart",
    tone: "pink",
    hint: "Teminės kolekcijos parduotuvėje",
    ok: () => bk.allCats.length > 0,
    stack: true,
    w: "minmax(240px, 1.2fr)",
    cols: [],
    val: p => [...(bk.cats.get(p.id) || [])].sort().join(","),
    cell: p =>
      `<div class="bkChipsIn">${bk.allCats
        .map(c => `<button type="button" class="bkTog" data-bk-cat="${esc(c.id)}" aria-pressed="${!!bk.cats.get(p.id)?.has(c.id)}">${esc(c.name)}</button>`)
        .join("")}</div>`,
    read: () => {},
    mass: {
      sum: "Pridėti į kolekciją arba pašalinti",
      modes: [
        ["add", "Pridėti"],
        ["remove", "Pašalinti"]
      ],
      form: () => massSelect("v", "Kolekcija", bk.allCats.map(c => [c.id, c.name])),
      apply: (p, v) => {
        const s = new Set(bk.cats.get(p.id) || []);
        if (v.mode === "add") s.add(v.v);
        else s.delete(v.v);
        bk.cats.set(p.id, s);
      }
    }
  },
  selectField("family", "Kvapo šeima", { col: "family", opts: () => bk.fams.map(f => [f.id, f.name]), ok: isScented, ico: "drop", tone: "pink", hint: "Gėlių, medienos, gurmaniški…" }),
  selectField("gender", "Kam (lytis)", { col: "gender", opts: () => Object.entries(VD.GENDER_NAME), ok: isScented, ico: "users", tone: "teal", hint: "Moterims, vyrams, unisex" }),
  textField("inspired", "Originalas", {
    col: "inspired",
    get: p => p.inspired,
    set: (p, v) => (p.inspired = v),
    group: "Priskyrimas",
    max: 120,
    ok: p => "inspired" in p && isScented(p),
    ph: "Tom Ford - Tobacco Vanille",
    ico: "star",
    tone: "yellow",
    hint: "„Įkvėpti …“ - prekės ženklas ir kvapas"
  }),
  {
    k: "notes",
    label: "Natos",
    group: "Priskyrimas",
    ico: "leaf",
    tone: "green",
    hint: "Viršutinės, širdies, bazinės",
    ok: isScented,
    stack: true,
    w: "minmax(300px, 1.6fr)",
    cols: ["notes"],
    val: p => JSON.stringify(p.notes || {}),
    cell: p => `<div class="bkNotes">${NOTE_TIERS.map(([t, l]) => `<label><span>${l}</span><input data-bi="${t}" value="${esc((p.notes?.[t] || []).join(", "))}" placeholder="-" /></label>`).join("")}</div>`,
    read: (c, p) => (p.notes = Object.fromEntries(NOTE_TIERS.map(([t]) => [t, list($(`[data-bi="${t}"]`, c).value)]))),
    check: p => {
      const n = p.notes || {};
      if (isPerfume(p)) return [!n.top?.length || !n.heart?.length || !n.base?.length ? "Kvepalams - viršutinės, širdies ir bazinės natos" : ""];
      return [!n.top?.length && !n.heart?.length && !n.base?.length ? "Įrašykite bent vieną natą" : ""];
    },
    mass: {
      sum: "Pridėti arba pašalinti natą",
      modes: [
        ["add", "Pridėti"],
        ["remove", "Pašalinti"]
      ],
      form: () => `${massSelect("tier", "Lygis", [...NOTE_TIERS, ["all", "Visi lygiai"]], "top")}${massIn("note", "Nata", { ph: "pvz. Vanilė" })}`,
      foot: m => (m === "remove" ? "Pašalinama iš pasirinkto lygio (didžiosios raidės nesvarbu)." : "Pridedama, jei tokios natos dar nėra."),
      check: v => (!v.note.trim() ? "Įrašykite natą" : v.mode === "add" && v.tier === "all" ? "Pridedant - pasirinkite vieną lygį" : ""),
      apply: (p, v) => {
        const note = v.note.trim();
        const notes = { top: [...(p.notes?.top || [])], heart: [...(p.notes?.heart || [])], base: [...(p.notes?.base || [])] };
        const tiers = v.tier === "all" ? ["top", "heart", "base"] : [v.tier];
        for (const t of tiers) {
          if (v.mode === "add" && !notes[t].some(x => fold(x) === fold(note))) notes[t].push(note);
          if (v.mode === "remove") notes[t] = notes[t].filter(x => fold(x) !== fold(note));
        }
        p.notes = notes;
      }
    }
  },
  selectField("conc", "Koncentracija", { col: "conc", opts: () => Object.entries(VD.CONC_NAME), ok: isPerfume, ico: "drop", tone: "purple", hint: "Tik kvepalams" }),
  {
    k: "attrs",
    label: "Savybės",
    group: "Kita",
    ico: "info",
    tone: "blue",
    hint: "Pagal kategoriją: degimo trukmė, vaškas…",
    ok: p => attrDefs(p).length > 0,
    stack: true,
    w: "minmax(280px, 1.4fr)",
    cols: ["attrs"],
    val: p => JSON.stringify(Object.fromEntries(Object.entries(p.attrs || {}).sort())),
    cell: p =>
      `<div class="bkAttrs">${attrDefs(p)
        .map(([k, label, unit]) =>
          ATTR_BOOL.has(k)
            ? `<label class="bkAttrB"><span>${esc(label)}</span><input type="checkbox" class="admSwitchInp" data-bi="a:${k}"${attr(p.attrs?.[k] !== false, "checked")} /></label>`
            : `<label><span>${esc(label)}${unit ? `, ${esc(unit)}` : ""}</span><input data-bi="a:${k}"${ATTR_TEXT.has(k) ? ' maxlength="60"' : ' inputmode="decimal"'} value="${esc(p.attrs?.[k] ?? "")}" placeholder="${esc(ATTR_PH[k] || "-")}" /></label>`
        )
        .join("")}</div>`,
    read: (c, p) => {
      const out = { ...(p.attrs || {}) };
      for (const el of $$("[data-bi^='a:']", c)) {
        const k = el.dataset.bi.slice(2);
        if (el.type === "checkbox") out[k] = el.checked;
        else if (ATTR_TEXT.has(k)) {
          if (el.value.trim()) out[k] = el.value.trim();
          else delete out[k];
        } else if (el.value.trim() !== "" && num(el.value) > 0) out[k] = round2(num(el.value));
        else delete out[k];
      }
      p.attrs = out;
    },
    mass: {
      sum: "Nustatyti savybę visiems tos kategorijos produktams",
      form: (m, ctx) => {
        const defs = new Map();
        for (const p of ctx.targets) for (const d of attrDefs(p)) defs.set(d[0], d);
        return [...defs.values()]
          .map(([k, label, unit]) =>
            ATTR_BOOL.has(k)
              ? massSelect(`a:${k}`, label, [
                  ["", "Nekeisti"],
                  ["1", "Taip"],
                  ["0", "Ne"]
                ])
              : massIn(`a:${k}`, `${label}${unit ? `, ${unit}` : ""}`, { ph: "Tuščia - nekeisti" })
          )
          .join("");
      },
      check: v => (Object.keys(v).some(k => k.startsWith("a:") && String(v[k]).trim() !== "") ? "" : "Įrašykite bent vieną savybę"),
      apply: (p, v) => {
        const out = { ...(p.attrs || {}) };
        for (const [k] of attrDefs(p)) {
          const x = String(v[`a:${k}`] ?? "").trim();
          if (!x) continue;
          if (ATTR_BOOL.has(k)) out[k] = x === "1";
          else if (ATTR_TEXT.has(k)) out[k] = x;
          else if (num(x) > 0) out[k] = round2(num(x));
        }
        p.attrs = out;
      }
    }
  },
  {
    k: "sample",
    label: "Mėginukas 2 ml",
    group: "Kita",
    ico: "gift",
    tone: "pink",
    hint: "Tik kvepalams",
    ok: isPerfume,
    w: "minmax(130px, 0.5fr)",
    cols: ["sample"],
    val: p => String(p.sample ?? ""),
    cell: p => `<input data-bi="v" inputmode="decimal" value="${esc(dec(p.sample ?? ""))}" placeholder="0" />`,
    read: (c, p) => (p.sample = num($('[data-bi="v"]', c).value) ?? 0),
    check: p => [!(p.sample >= 0) ? "Mėginuko kaina - skaičius" : ""],
    mass: { sum: "Nustatyti kainą", form: () => massIn("v", "Kaina, €", { ph: "3,90", attrs: 'inputmode="decimal"' }), check: v => (num(v.v) >= 0 ? "" : "Įrašykite kainą"), apply: (p, v) => (p.sample = round2(num(v.v))) }
  },
  {
    k: "look",
    label: "Spalvos",
    group: "Kita",
    ico: "drop",
    tone: "indigo",
    hint: "Fonas (ir skystis kvepalams), kol nėra nuotraukos",
    ok: () => true,
    w: "minmax(130px, 0.5fr)",
    cols: ["look"],
    val: p => JSON.stringify(p.look || {}),
    cell: p =>
      `<span class="bkColors"><input type="color" data-bi="tint" value="${esc(p.look?.tint || "#F7F1E8")}" aria-label="Fonas" />${
        isPerfume(p) ? `<input type="color" data-bi="liquid" value="${esc(p.look?.liquid || "#E8D9C4")}" aria-label="Skystis" />` : ""
      }</span>`,
    read: (c, p) => {
      const look = { ...(p.look || {}) };
      look.tint = $('[data-bi="tint"]', c).value;
      const l = $('[data-bi="liquid"]', c);
      if (l) look.liquid = l.value;
      p.look = look;
    },
    mass: {
      sum: "Fono spalva visiems",
      form: () => `<label class="axField"><span>Fonas</span><input type="color" name="tint" value="#F7F1E8" /></label>`,
      apply: (p, v) => (p.look = { ...(p.look || {}), tint: v.tint })
    }
  },
  {
    k: "rank",
    label: "Eilė",
    group: "Kita",
    ico: "sort",
    tone: "gray",
    hint: "Rikiavimas parduotuvėje (mažesnis - pirmiau)",
    ok: () => true,
    w: "minmax(110px, 0.45fr)",
    cols: ["rank"],
    val: p => String(p.rank ?? ""),
    cell: p => `<input data-bi="v" type="number" inputmode="numeric" step="1" value="${esc(p.rank ?? 100)}" />`,
    read: (c, p) => (p.rank = Number($('[data-bi="v"]', c).value)),
    check: p => [!Number.isInteger(p.rank) ? "Eilė - sveikas skaičius" : ""],
    mass: {
      sum: "Nustatyti, pridėti arba iš eilės",
      modes: [
        ["set", "Nustatyti"],
        ["add", "Pridėti"],
        ["seq", "Iš eilės"]
      ],
      form: m => (m === "seq" ? massIn("n", "Pradžia", { type: "number", value: "10" }) + massIn("step", "Žingsnis", { type: "number", value: "10" }) : massIn("n", m === "add" ? "Kiek pridėti" : "Eilė", { type: "number", ph: "100" })),
      foot: m => (m === "seq" ? "Eilė - pagal produktų tvarką šiame sąraše." : ""),
      check: v => (!Number.isInteger(Number(v.n)) || String(v.n).trim() === "" ? "Įrašykite sveiką skaičių" : ""),
      apply: (p, v, i) => {
        if (v.mode === "set") p.rank = Number(v.n);
        if (v.mode === "add") p.rank = (p.rank ?? 100) + Number(v.n);
        if (v.mode === "seq") p.rank = Number(v.n) + i * (Number(v.step) || 10);
      }
    }
  },
  {
    k: "added",
    label: "Pridėta",
    group: "Kita",
    ico: "clock",
    tone: "brown",
    hint: "Data („Naujausi“ rikiavimui)",
    ok: () => true,
    w: "minmax(160px, 0.6fr)",
    cols: ["added"],
    val: p => p.added || "",
    cell: p => `<input data-bi="v" type="date" value="${esc(p.added || "")}" />`,
    read: (c, p) => (p.added = $('[data-bi="v"]', c).value),
    check: p => [!/^\d{4}-\d{2}-\d{2}$/.test(p.added || "") ? "Įrašykite datą" : ""],
    mass: { sum: "Nustatyti datą", form: () => massIn("v", "Data", { type: "date", value: new Date().toISOString().slice(0, 10) }), check: v => (v.v ? "" : "Pasirinkite datą"), apply: (p, v) => (p.added = v.v) }
  }
];
const BULK_FIELD = Object.fromEntries(BULK_FIELDS.map(f => [f.k, f]));
// Lauko langelis pavadinimo stulpelyje (kai „Pavadinimas“ įjungtas) - įvedimo laukas
BULK_FIELD.name.cell = p => `<input data-bi="v" maxlength="60" value="${esc(p.name || "")}" aria-label="Pavadinimas" />`;

// ── Pasirinkti laukai: įrenginyje (localStorage) ir paskyroje (profiles.admin_prefs) - naujesnis laimi ──
function bulkPrefs() {
  let local = null;
  try {
    local = JSON.parse(localStorage.getItem(BULK_PREF_KEY) || "null");
  } catch {
    local = null;
  }
  const remote = VD.auth.profile?.admin_prefs?.bulk || null;
  const pick = remote?.fields && (!local?.fields || (remote.at || 0) > (local.at || 0)) ? remote : local;
  const fields = (pick?.fields || BULK_DEF).filter(k => BULK_FIELD[k]);
  return fields.length ? fields : [...BULK_DEF];
}
let bulkPrefT = 0;
function bulkSavePrefs(fields) {
  const v = { fields, at: Date.now() };
  try {
    localStorage.setItem(BULK_PREF_KEY, JSON.stringify(v));
  } catch {
    // privatus naršymas - lieka tik šiam kartui
  }
  clearTimeout(bulkPrefT);
  bulkPrefT = setTimeout(async () => {
    const uid = VD.auth.user?.id;
    if (!uid) return;
    const prefs = { ...(VD.auth.profile?.admin_prefs || {}), bulk: v };
    try {
      await sbRest(`profiles?id=eq.${encodeURIComponent(uid)}`, { method: "PATCH", body: { admin_prefs: prefs } });
      if (VD.auth.profile) VD.auth.profile.admin_prefs = prefs;
    } catch {
      // stulpelio dar nėra (migracija 20261203130000) - užtenka įrenginio
    }
  }, 700);
}
const bulkOrder = keys => BULK_FIELDS.filter(f => keys.includes(f.k)).map(f => f.k);
// Laukai, kurie taikomi bent vienam pažymėtam produktui
const bulkApplicable = f => bk.ids.some(id => f.ok(bk.work.get(id)));
const bulkActive = () => bk.fields.filter(k => k !== "name" && bulkApplicable(BULK_FIELD[k])).map(k => BULK_FIELD[k]);

// ── Ekranas ───────────────────────────────────────────
async function renderBulk(main, _param, seq) {
  const qs = new URLSearchParams(location.search);
  const back = { href: "admin/kvapai", label: "Produktai" };
  main.innerHTML = pageHTML({ title: "Masinis redagavimas", back, body: loading(6), cls: "axBulk" });
  const [rows, fams] = await Promise.all([loadProducts(true), sbRest("families?select=*&order=sort.asc").catch(() => VD.CAT.families)]);
  if (stale(seq)) return;
  const type = qs.get("kategorija");
  const want = qs.get("ids") ? qs.get("ids").split(",").map(s => decodeURIComponent(s)).filter(Boolean) : null;
  const pick = want ? want.map(id => rows.find(p => p.id === id)).filter(Boolean) : type ? rows.filter(p => (p.type || "kvepalai") === type) : [];
  if (!pick.length) {
    main.innerHTML = pageHTML({
      title: "Masinis redagavimas",
      back,
      body: emptyBox("Nepasirinkta produktų", "Produktų sąraše paspauskite „Pasirinkti“, pažymėkite produktus ir „Redaguoti“ - arba pasirinkite kategoriją ir „Redaguoti visus“.", `<a class="btn primary" href="admin/kvapai?pasirinkti=1" data-nav>Pasirinkti produktus</a>`)
    });
    return;
  }
  Object.assign(bk, {
    ids: pick.map(p => p.id),
    orig: new Map(pick.map(p => [p.id, structuredClone(p)])),
    work: new Map(pick.map(p => [p.id, structuredClone(p)])),
    cats: new Map(pick.map(p => [p.id, new Set(prodState.pcats.get(p.id) || [])])),
    origCats: new Map(pick.map(p => [p.id, new Set(prodState.pcats.get(p.id) || [])])),
    allCats: prodState.cats,
    fams: fams?.length ? fams : VD.CAT.families,
    fields: bulkOrder(bulkPrefs()),
    errs: new Map(),
    last: null,
    seq
  });
  const types = new Map();
  for (const p of pick) types.set(p.type || "kvepalai", (types.get(p.type || "kvepalai") || 0) + 1);
  const sub = `${esc(nProducts(pick.length))} · ${[...types].map(([t, n]) => (types.size > 1 ? `${esc(typeShort(t))} ${n}` : esc(VD.TYPES.find(x => x.id === t)?.name || t))).join(" · ")}`;
  main.innerHTML = pageHTML({
    title: "Masinis redagavimas",
    back,
    sub,
    cls: "axBulk",
    actions: `${barBtn("undo", "Atšaukti visus neišsaugotus pakeitimus", "data-bk-revert hidden")}<button class="axSave" type="button" data-dirty disabled data-bk-save>Išsaugoti</button>`,
    tools: `<div class="bkBar" id="bkBar"></div>`,
    body: `<div class="bkDone" id="bkDone" hidden></div><p class="formErr axErr" id="bkErr" role="alert" hidden></p><div id="bkMass"></div><h2 class="igHead bkListHead" id="bkListHead"></h2><div class="bkGrid" id="bkGrid" role="grid" aria-label="Produktai"></div>`
  });
  hydrateIcons(main);
  bulkPaint();
  bindBulk(main);
}
function bulkPaint() {
  bulkPaintBar();
  bulkPaintMass();
  bulkPaintGrid();
  bulkSync();
}
// Laukų juosta: „Laukai“ (visas sąrašas) + kapsulės (įjungtos - juodos su ✓, kitos - su +)
function bulkPaintBar() {
  const box = $("#bkBar");
  if (!box) return;
  const avail = BULK_FIELDS.filter(bulkApplicable);
  box.innerHTML = `<button type="button" class="bkFieldsBtn" data-bk-fields aria-haspopup="dialog">${glyph("columns")}<span>Laukai</span><small>${bk.fields.filter(k => avail.some(f => f.k === k)).length}</small></button><div class="bkChips" role="group" aria-label="Redaguojami laukai">${avail
    .map(f => {
      const on = bk.fields.includes(f.k);
      return `<button type="button" class="bkChip${on ? " on" : ""}" data-bk-chip="${f.k}" aria-pressed="${on}">${glyph(on ? "check" : "plus")}<span>${esc(f.label)}</span></button>`;
    })
    .join("")}</div>`;
  hydrateIcons(box);
}
// „Keisti visiems“ (telefone ir planšetėje; kompiuteryje - stulpelių antraštėse)
function bulkPaintMass() {
  const box = $("#bkMass");
  if (!box) return;
  const fields = [...(bk.fields.includes("name") ? [BULK_FIELD.name] : []), ...bulkActive()];
  box.innerHTML = fields.length
    ? groupHTML(fields.map(f => navRow({ button: true, attrs: `data-bk-mass="${f.k}"`, ico: f.ico, tone: f.tone, title: esc(f.label), sub: esc(f.mass.sum) })).join(""), {
        head: `Keisti visiems · ${bk.ids.length}`,
        cls: "bkMassList"
      })
    : "";
  hydrateIcons(box);
}
const BK_NAME_W = "minmax(250px, 1.3fr)";
function bulkCols() {
  return [BK_NAME_W, ...bulkActive().map(f => f.w || "minmax(180px, 1fr)")].join(" ");
}
// Mažiausias eilutės plotis - stulpelių minmax(...) sumos (kompiuteryje lentelė slenka į šoną, ne suspaudžiama)
function bulkMinW() {
  return [BK_NAME_W, ...bulkActive().map(f => f.w || "minmax(180px, 1fr)")].reduce((s, w) => s + (parseFloat((/minmax\((\d+)px/.exec(w) || [])[1]) || 0), 0);
}
function bulkRowHTML(id) {
  const p = bk.work.get(id);
  const o = bk.orig.get(id);
  const nameOn = bk.fields.includes("name");
  const chg = f => (String(f.val(p)) !== String(f.val(o)) ? " chg" : "");
  const err = bk.errs.get(id);
  return `<div class="bkRow${err ? " bad" : ""}" data-id="${esc(id)}" role="row"><div class="bkCell bkNameC${nameOn ? chg(BULK_FIELD.name) : ""}"${nameOn ? ' data-f="name"' : ""} role="rowheader">${thumb(p)}<div class="bkNameIn">${
    nameOn ? BULK_FIELD.name.cell(p) : `<b>${esc(p.name)}</b>`
  }<small>${esc([typeName(p), (p.sizes || []).map(sizeLabel).join(" / ")].filter(Boolean).join(" · "))}</small></div><a class="bkOpen" href="admin/kvapai/${esc(id)}" data-nav aria-label="Atidaryti „${esc(p.name)}“" title="Atidaryti produktą">${glyph(
    "chev-right"
  )}</a></div>${bulkActive()
    .map(
      f =>
        `<div class="bkCell${f.stack ? " stack" : ""}${f.ok(p) ? chg(f) : " na"}" data-f="${f.k}" role="gridcell"><span class="bkLbl">${esc(f.label)}</span><div class="bkIn">${
          f.ok(p) ? f.cell(p) : `<span class="bkNa">Netaikoma</span>`
        }</div></div>`
    )
    .join("")}${err ? `<p class="bkRowErr">${esc(err.join(" · "))}</p>` : ""}</div>`;
}
function bulkPaintGrid() {
  const grid = $("#bkGrid");
  if (!grid) return;
  const top = grid.scrollTop;
  const left = grid.scrollLeft;
  const fields = bulkActive();
  grid.style.setProperty("--bkCols", bulkCols());
  grid.style.setProperty("--bkMin", `${bulkMinW()}px`);
  grid.innerHTML = `<div class="bkHeadRow" role="row"><div class="bkHc bkNameH" role="columnheader"><span>Produktas</span>${
    bk.fields.includes("name") ? `<button type="button" class="bkColAll" data-bk-mass="name">Visiems</button>` : ""
  }</div>${fields.map(f => `<div class="bkHc" role="columnheader" data-f="${f.k}"><span>${esc(f.label)}</span><button type="button" class="bkColAll" data-bk-mass="${f.k}" aria-label="${esc(f.label)}: keisti visiems">Visiems</button></div>`).join("")}</div>${bk.ids
    .map(bulkRowHTML)
    .join("")}`;
  hydrateIcons(grid);
  grid.scrollTop = top;
  grid.scrollLeft = left;
  $("#bkListHead").textContent = `Produktai · ${bk.ids.length}`;
}
function bulkPaintRow(id) {
  const row = $(`#bkGrid .bkRow[data-id="${CSS.escape(id)}"]`);
  if (!row) return;
  row.outerHTML = bulkRowHTML(id);
  hydrateIcons($(`#bkGrid .bkRow[data-id="${CSS.escape(id)}"]`));
}
// Pakeisti produktai ir laukai: „Išsaugoti (N)“, „Atšaukti visus“, neišsaugotų perspėjimas
function bulkChanged(id) {
  const p = bk.work.get(id);
  const o = bk.orig.get(id);
  return BULK_FIELDS.filter(f => String(f.val(p)) !== String(f.val(o)));
}
const bulkDirtyIds = () => bk.ids.filter(id => bulkChanged(id).length);
function bulkSync() {
  const n = bulkDirtyIds().length;
  A.dirty = n > 0;
  const b = $("[data-bk-save]");
  if (b && !b.classList.contains("loading")) b.textContent = n ? `Išsaugoti (${n})` : "Išsaugoti";
  const r = $("[data-bk-revert]");
  if (r) r.hidden = !n;
}
function markCell(cell, id) {
  const f = BULK_FIELD[cell.dataset.f];
  if (!f) return;
  cell.classList.toggle("chg", String(f.val(bk.work.get(id))) !== String(f.val(bk.orig.get(id))));
}

function bindBulk(main) {
  const page = $(".axBulk", main);
  const onEdit = e => {
    const t = e.target;
    if (!(t instanceof Element) || !t.matches("[data-bi]")) return;
    const cell = t.closest(".bkCell[data-f]");
    const row = t.closest(".bkRow");
    if (!cell || !row) return;
    const id = row.dataset.id;
    const f = BULK_FIELD[cell.dataset.f];
    if (f.k === "type" && e.type === "input") return;
    f.read(cell, bk.work.get(id));
    bulkEdited();
    if (f.k === "type") {
      bulkPaintRow(id);
      bulkPaintBar();
    } else markCell(cell, id);
    bulkRecheck(id);
    bulkSync();
  };
  page.addEventListener("input", onEdit);
  page.addEventListener("change", e => {
    const t = e.target;
    if (t instanceof Element && t.matches("[data-bk-img-add]")) return bulkAddImages(t);
    onEdit(e);
  });
  page.addEventListener("click", e => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    const chip = t.closest("[data-bk-chip]");
    if (chip) return bulkToggleField(chip.dataset.bkChip);
    if (t.closest("[data-bk-fields]")) return bulkFieldsSheet();
    const m = t.closest("[data-bk-mass]");
    if (m) return bulkMassSheet(m.dataset.bkMass);
    if (t.closest("[data-bk-save]")) return busy(t.closest("[data-bk-save]"), bulkSave).then(bulkSync);
    if (t.closest("[data-bk-revert]")) return bulkRevert();
    if (t.closest("[data-bk-undo]")) return busy(t.closest("[data-bk-undo]"), bulkUndo);
    const row = t.closest(".bkRow");
    if (!row) return;
    const id = row.dataset.id;
    const st = t.closest("[data-bstep]");
    if (st) {
      const inp = $('[data-bi="v"]', st.closest(".bkStep"));
      inp.value = String(Math.max(0, (Number(inp.value) || 0) + Number(st.dataset.bstep)));
      return inp.dispatchEvent(new Event("input", { bubbles: true }));
    }
    const cat = t.closest("[data-bk-cat]");
    if (cat) {
      const s = new Set(bk.cats.get(id) || []);
      s.has(cat.dataset.bkCat) ? s.delete(cat.dataset.bkCat) : s.add(cat.dataset.bkCat);
      bk.cats.set(id, s);
      cat.setAttribute("aria-pressed", String(s.has(cat.dataset.bkCat)));
      bulkEdited();
      markCell(cat.closest(".bkCell"), id);
      return bulkSync();
    }
    const img = t.closest("[data-bk-img]");
    if (img) bulkImageAction(id, Number(img.dataset.bkImg));
  });
  // Lentelėje: Enter - tas pats laukas kitame produkte (Shift+Enter - ankstesniame), kaip skaičiuoklėje
  page.addEventListener("keydown", e => {
    const t = e.target;
    if (e.key !== "Enter" || !(t instanceof Element) || !t.matches("input[data-bi]") || e.isComposing) return;
    const cell = t.closest(".bkCell[data-f]");
    const row = t.closest(".bkRow");
    if (!cell || !row) return;
    e.preventDefault();
    const rows = $$("#bkGrid .bkRow");
    const next = rows[rows.indexOf(row) + (e.shiftKey ? -1 : 1)];
    const sameIdx = $$(`[data-bi="${CSS.escape(t.dataset.bi)}"]`, cell).indexOf(t);
    const target = next && $$(`.bkCell[data-f="${cell.dataset.f}"] [data-bi="${CSS.escape(t.dataset.bi)}"]`, next)[Math.max(0, sameIdx)];
    if (target) {
      target.focus();
      target.select?.();
    } else t.blur();
  });
}
// Naujas pakeitimas - ankstesnio išsaugojimo „Atšaukti“ nebegalioja (kad negrąžintų naujų pakeitimų)
function bulkEdited() {
  if (!bk.last) return;
  bk.last = null;
  const d = $("#bkDone");
  if (d) d.hidden = true;
}
function bulkToggleField(k) {
  const on = bk.fields.includes(k);
  bk.fields = bulkOrder(on ? bk.fields.filter(x => x !== k) : [...bk.fields, k]);
  bulkSavePrefs(bk.fields);
  bulkPaint();
  if (!on) requestAnimationFrame(() => $(`#bkGrid .bkHc[data-f="${k}"]`)?.scrollIntoView({ inline: "nearest", block: "nearest", behavior: reduceMotion() ? "auto" : "smooth" }));
}
// Visų laukų sąrašas grupėmis (kaip iOS „Nustatymai“): jungikliai, „Numatytieji“
function bulkFieldsSheet() {
  const draw = () =>
    `<div class="sheetPad bkPick">${BULK_GROUPS.map(g => {
      const fs = BULK_FIELDS.filter(f => f.group === g);
      return groupHTML(
        fs
          .map(f => {
            const can = bulkApplicable(f);
            return `<label class="axField axSwitchRow bkPickRow${can ? "" : " off"}">${icoHTML(f.ico, f.tone, "sm")}<span class="axRowTxt"><b>${esc(f.label)}</b><small>${esc(
              can ? f.hint : f.k === "cats" && !bk.allCats.length ? "Kolekcijų dar nėra" : "Netaikoma pažymėtiems"
            )}</small></span><input type="checkbox" class="admSwitchInp" data-bk-pick="${f.k}"${attr(bk.fields.includes(f.k), "checked")} /></label>`;
          })
          .join(""),
        { head: esc(g) }
      );
    }).join("")}<button class="btn ghost block" type="button" data-bk-def>Numatytieji: Pavadinimas, Kaina, Likutis</button><p class="igFoot bkPickFoot">Pasirinkimas išsaugomas - kitą kartą (ir kitame įrenginyje) atsidarys tie patys laukai, kol jų nepakeisite.</p></div>`;
  openSheet({ title: "Redaguojami laukai", html: draw() });
  const body = $("#sheetBody");
  body.addEventListener("change", e => {
    const inp = e.target instanceof Element && e.target.closest("[data-bk-pick]");
    if (!inp) return;
    const k = inp.dataset.bkPick;
    bk.fields = bulkOrder(inp.checked ? [...new Set([...bk.fields, k])] : bk.fields.filter(x => x !== k));
    bulkSavePrefs(bk.fields);
    bulkPaint();
  });
  body.addEventListener("click", e => {
    if (!(e.target instanceof Element) || !e.target.closest("[data-bk-def]")) return;
    bk.fields = [...BULK_DEF];
    bulkSavePrefs(bk.fields);
    bulkPaint();
    for (const inp of $$("[data-bk-pick]", body)) inp.checked = BULK_DEF.includes(inp.dataset.bkPick);
  });
}
// „Keisti visiems“: būdas (segmentai), laukai, „Taikyti N produktams“; pritaikius - „Atšaukti“
function bulkMassSheet(k) {
  const f = BULK_FIELD[k];
  if (!f?.mass) return;
  const targets = bk.ids.filter(id => f.ok(bk.work.get(id)));
  const ctx = { targets: targets.map(id => bk.work.get(id)) };
  let mode = f.mass.modes?.[0]?.[0] || "";
  const inner = () =>
    `${f.mass.modes ? segHTML(f.mass.modes, mode, "data-bk-mode") : ""}<div class="ig bkMassForm">${f.mass.form(mode, ctx)}</div>${f.mass.foot?.(mode) ? `<p class="igFoot">${esc(f.mass.foot(mode))}</p>` : ""}`;
  openSheet({
    title: `${f.label}: visiems`,
    html: `<form class="sheetPad bkMass" novalidate><div data-bk-inner>${inner()}</div><button class="btn primary block" type="submit">Taikyti: ${esc(nProducts(targets.length))}</button>${
      targets.length < bk.ids.length ? `<p class="igFoot bkMassNa">Kitiems ${bk.ids.length - targets.length} - netaikoma.</p>` : ""
    }</form>`
  });
  const form = $("#sheetBody form");
  const focus = () => {
    const x = $("[data-bk-inner] input:not([type=checkbox]):not([type=file]):not([type=color]), [data-bk-inner] textarea", form);
    if (x && window.matchMedia("(pointer: fine)").matches) x.focus();
  };
  focus();
  form.addEventListener("click", e => {
    const b = e.target instanceof Element && e.target.closest("[data-bk-mode]");
    if (!b) return;
    mode = b.dataset.bkMode;
    $("[data-bk-inner]", form).innerHTML = inner();
    hydrateIcons(form);
    focus();
  });
  form.addEventListener("change", e => {
    const fi = e.target instanceof Element && e.target.closest('input[type="file"]');
    if (fi) $("[data-bk-files]", form).textContent = fi.files.length ? [...fi.files].map(x => x.name).join(", ") : "Nepasirinkta";
  });
  form.addEventListener("submit", e => {
    e.preventDefault();
    const v = { mode };
    for (const el of form.elements) {
      if (!el.name) continue;
      if (el.type === "checkbox") v[el.name] = el.checked;
      else if (el.type === "file") v[el.name] = [...el.files];
      else v[el.name] = el.value;
    }
    if ("pct" in v) v.pct = num(v.pct);
    const err = f.mass.check?.(v, ctx);
    if (err) return toast(err, { icon: "info" });
    busy($("button[type=submit]", form), async () => {
      if (f.mass.prepare) await f.mass.prepare(v);
      const snap = targets.map(id => [id, structuredClone(bk.work.get(id)), new Set(bk.cats.get(id) || [])]);
      targets.forEach((id, i) => f.mass.apply(bk.work.get(id), v, i));
      const changed = snap.filter(([id, before, cats]) => String(f.val(before)) !== String(f.val(bk.work.get(id))) || (f.k === "cats" && [...cats].sort().join() !== [...(bk.cats.get(id) || [])].sort().join())).length;
      closeSheet();
      bulkEdited();
      if (f.k === "type") bulkPaint();
      else bulkPaintGrid();
      bulkSync();
      toast(changed ? `${f.label}: pakeista ${nProducts(changed)}` : `${f.label}: nieko nepakeista`, {
        icon: changed ? "check" : "info",
        ...(changed
          ? {
              action: "Atšaukti",
              ms: 6000,
              onAction: () => {
                for (const [id, before, cats] of snap) {
                  bk.work.set(id, before);
                  bk.cats.set(id, cats);
                }
                bulkPaint();
              }
            }
          : {})
      });
    });
  });
}
async function bulkImageAction(id, i) {
  const p = bk.work.get(id);
  const n = p.images.length;
  const act = await actionSheet({
    title: `${p.name}: nuotrauka ${i + 1} iš ${n}`,
    actions: [
      { key: "first", label: "Padaryti pagrindine", ico: "star", disabled: i === 0 },
      { key: "left", label: "Perkelti kairėn", ico: "chev-left", disabled: i === 0 },
      { key: "right", label: "Perkelti dešinėn", ico: "chev-right", disabled: i === n - 1 },
      { key: "rm", label: "Pašalinti", ico: "trash", danger: true }
    ]
  });
  if (!act) return;
  const imgs = [...p.images];
  if (act === "rm") imgs.splice(i, 1);
  if (act === "first") moveItem(imgs, i, 0);
  if (act === "left") moveItem(imgs, i, i - 1);
  if (act === "right") moveItem(imgs, i, i + 1);
  p.images = imgs;
  bulkEdited();
  bulkPaintRow(id);
  bulkSync();
}
async function bulkAddImages(input) {
  const files = [...input.files];
  const id = input.closest(".bkRow")?.dataset.id;
  input.value = "";
  if (!files.length || !id) return;
  const label = input.closest("label");
  label.classList.add("loading");
  try {
    const urls = await uploadImages(files, id, 1600, { product: true });
    const p = bk.work.get(id);
    p.images = [...(p.images || []), ...urls];
    bulkEdited();
    bulkPaintRow(id);
    bulkSync();
    toast(`${plural(urls.length, "nuotrauka įkelta", "nuotraukos įkeltos", "nuotraukų įkelta")} - neužmirškite išsaugoti`, { icon: "check", ms: 3200 });
  } catch (err) {
    toast(errText(err), { icon: "info", ms: 4200 });
  } finally {
    label.classList.remove("loading");
  }
}
// Visi neišsaugoti pakeitimai - atgal į duomenų bazės reikšmes
function bulkRevert() {
  for (const id of bk.ids) {
    bk.work.set(id, structuredClone(bk.orig.get(id)));
    bk.cats.set(id, new Set(bk.origCats.get(id)));
  }
  bk.errs.clear();
  $("#bkErr").hidden = true;
  bulkPaint();
  toast("Neišsaugoti pakeitimai atšaukti", { icon: "undo" });
}
// Klaida pataisyta - raudonas žymėjimas nuimamas iškart (nelaukiant kito „Išsaugoti“)
function bulkRecheck(id) {
  if (!bk.errs.has(id)) return;
  const p = bk.work.get(id);
  const e = [...new Set(bulkChanged(id).flatMap(f => f.check?.(p) || []).filter(Boolean))];
  const row = $(`#bkGrid .bkRow[data-id="${CSS.escape(id)}"]`);
  if (e.length) bk.errs.set(id, e);
  else bk.errs.delete(id);
  if (!row) return;
  row.classList.toggle("bad", !!e.length);
  const box = $(".bkRowErr", row);
  if (box && e.length) box.textContent = e.join(" · ");
  else box?.remove();
  if (!bk.errs.size) $("#bkErr").hidden = true;
}
// Tikrinami tik pakeisti laukai (senų duomenų trūkumai išsaugoti netrukdo)
function bulkValidate(ids) {
  bk.errs.clear();
  for (const id of ids) {
    const p = bk.work.get(id);
    const e = [...new Set(bulkChanged(id).flatMap(f => f.check?.(p) || []).filter(Boolean))];
    if (e.length) bk.errs.set(id, e);
  }
  return bk.errs.size;
}
function bulkPatch(id) {
  const p = bk.work.get(id);
  const patch = {};
  for (const f of bulkChanged(id)) for (const c of f.cols) if (c in p || c === "i18n") patch[c] = p[c] ?? null;
  if (patch.sizes) patch.sizes = [...patch.sizes].sort((a, b) => a.ml - b.ml);
  return patch;
}
async function bulkSave() {
  const ids = bulkDirtyIds();
  if (!ids.length) return;
  const bad = bulkValidate(ids);
  const errBox = $("#bkErr");
  if (bad) {
    bulkPaintGrid();
    errBox.hidden = false;
    errBox.textContent = `Pataisykite: ${nProducts(bad)} su klaidomis (pažymėta raudonai).`;
    $("#bkGrid .bkRow.bad")?.scrollIntoView({ block: "center", behavior: reduceMotion() ? "auto" : "smooth" });
    return;
  }
  errBox.hidden = true;
  const btn = $("[data-bk-save]");
  const before = new Map();
  const failed = [];
  await runPool(
    ids,
    async id => {
      const patch = bulkPatch(id);
      const o = bk.orig.get(id);
      const prev = { patch: Object.fromEntries(Object.keys(patch).map(c => [c, o[c] ?? null])), cats: new Set(bk.origCats.get(id)) };
      try {
        let row = o;
        if (Object.keys(patch).length) row = await patchProduct(id, patch);
        // Kolekcijos
        const now = bk.cats.get(id) || new Set();
        const was = bk.origCats.get(id) || new Set();
        const rm = [...was].filter(c => !now.has(c));
        const add = [...now].filter(c => !was.has(c));
        if (rm.length) await sbRest(`product_categories?product_id=eq.${encodeURIComponent(id)}&category_id=in.(${rm.map(encodeURIComponent).join(",")})`, { method: "DELETE" });
        if (add.length) await sbRest("product_categories", { method: "POST", body: add.map(c => ({ product_id: id, category_id: c })) });
        prodState.pcats.set(id, [...now]);
        before.set(id, prev);
        bk.orig.set(id, structuredClone(row));
        bk.work.set(id, structuredClone(row));
        bk.origCats.set(id, new Set(now));
      } catch (err) {
        failed.push(id);
        bk.errs.set(id, [errText(err)]);
      }
    },
    6,
    (done, all) => {
      if (btn) btn.innerHTML = `<span class="spin"></span>Išsaugoma ${done}/${all}`;
    }
  );
  bk.last = before.size ? { before } : null;
  bulkPaintGrid();
  bulkSync();
  paintProducts();
  await VD.refreshCatalog({ rerender: false }).catch(() => {});
  // Vėl turime - pasiūlome pranešti laukiantiems
  for (const [id, prev] of before) if (prev.patch.stock === 0 && bk.orig.get(id).stock !== 0) offerRestockNotify(bk.orig.get(id));
  bulkPaintDone(before.size, failed.length);
}
function bulkPaintDone(ok, bad) {
  const d = $("#bkDone");
  if (!d) return;
  d.hidden = !ok && !bad;
  d.classList.toggle("warn", !!bad);
  d.innerHTML = `<span class="bkDoneIco">${glyph(bad ? "info" : "check")}</span><div class="bkDoneTxt"><b>${ok ? `Išsaugota: ${esc(nProducts(ok))}` : "Neišsaugota"}</b><small>${
    bad ? `${esc(nProducts(bad))} nepavyko - žr. raudonai pažymėtus.` : "Parduotuvėje matoma iškart."
  }</small></div>${ok ? `<button type="button" class="btn small ghost" data-bk-undo>${glyph("undo")}Atšaukti</button><button type="button" class="btn small primary" data-adm-rebuild>${glyph("upload")}Atnaujinti svetainę</button>` : ""}`;
  hydrateIcons(d);
  d.scrollIntoView({ block: "nearest", behavior: reduceMotion() ? "auto" : "smooth" });
  if (!bad) toast(`Išsaugota: ${nProducts(ok)}`, { icon: "check", ms: 2600 });
}
// Po išsaugojimo „Atšaukti“: grąžinamos buvusios išsaugotų laukų reikšmės ir kolekcijos
async function bulkUndo() {
  const last = bk.last;
  if (!last) return;
  await runPool([...last.before], async ([id, prev]) => {
    let row = bk.orig.get(id);
    if (Object.keys(prev.patch).length) row = await patchProduct(id, prev.patch);
    const now = bk.origCats.get(id) || new Set();
    const rm = [...now].filter(c => !prev.cats.has(c));
    const add = [...prev.cats].filter(c => !now.has(c));
    if (rm.length) await sbRest(`product_categories?product_id=eq.${encodeURIComponent(id)}&category_id=in.(${rm.map(encodeURIComponent).join(",")})`, { method: "DELETE" });
    if (add.length) await sbRest("product_categories", { method: "POST", body: add.map(c => ({ product_id: id, category_id: c })) });
    prodState.pcats.set(id, [...prev.cats]);
    bk.orig.set(id, structuredClone(row));
    bk.work.set(id, structuredClone(row));
    bk.origCats.set(id, new Set(prev.cats));
    bk.cats.set(id, new Set(prev.cats));
  });
  bk.last = null;
  $("#bkDone").hidden = true;
  bulkPaint();
  paintProducts();
  await VD.refreshCatalog({ rerender: false }).catch(() => {});
  toast("Pakeitimai atšaukti", { icon: "undo" });
}
