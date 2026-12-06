// 08 - Nustatymai (lentelė settings, viena eilutė id=1, laukas data - tas pats formatas kaip catalog.json „settings“).
// Grupės kaip iOS „Nustatymai“ - kiekviena savo ekrane admin/nustatymai/<grupė>: parduotuvė, pristatymas ir grąžinimas,
// mėginukai ir pakavimas, įmonės rekvizitai, lankytojų matavimas. Vitrinos dalys „Prekių kortelės“ ir „Mūsų istorija“ -
// tas pats mechanizmas (admin/vitrina/korteles, admin/vitrina/istorija). Saugant sujungiama su naujausia versija
// duomenų bazėje - kiti laukai neprarandami. Čia pat - „Daugiau“ ekranas (admin/daugiau).
const COUNTRY_NAME = { LT: "Lietuva", LV: "Latvija", EE: "Estija" };
// v33g: pristatymo būdai (vežėjas.tipas) ir zonos - kaip parduotuvėje (05-state.js ZONES)
const ZONE_METHODS = [
  ["omniva.locker", "Omniva paštomatas"],
  ["lpexpress.locker", "LP Express paštomatas"],
  ["dpd.locker", "DPD Pickup paštomatas"],
  ["omniva.courier", "Omniva kurjeris"],
  ["lpexpress.courier", "LP Express kurjeris"],
  ["dpd.courier", "DPD kurjeris"]
];
const zonesOf = S =>
  Array.isArray(S.zones) && S.zones.length
    ? S.zones
    : [
        {
          id: "lt",
          countries: S.countries || ["LT"],
          freeFrom: S.freeShippingFrom,
          methods: (S.shipping || []).map(o => ({ id: o.id, carrier: o.id === "omniva" ? "omniva" : "dpd", kind: o.id === "omniva" ? "locker" : "courier", price: o.price, days: String(o.days || "").replace(/[^\d-]/g, "") }))
        }
      ];
const unfilled = v => (/^\[.*\]$/.test(String(v || "")) ? "" : v);
const sfld = (name, label, value, { type = "text", ph = "", mode = "", max = 200 } = {}) =>
  fieldHTML(label, `<input name="${name}" type="${type}"${mode ? ` inputmode="${mode}"` : ""} maxlength="${max}" value="${esc(value ?? "")}"${ph ? ` placeholder="${esc(ph)}"` : ""} />`);
const sarea = (name, label, value, { ph = "", rows = 4 } = {}) => fieldHTML(label, `<textarea name="${name}" rows="${rows}" maxlength="1500"${ph ? ` placeholder="${esc(ph)}"` : ""}>${esc(value ?? "")}</textarea>`, { stack: true });
const sswitch = (name, label, on) => `<label class="axField axSwitchRow"><span>${label}</span><input type="checkbox" name="${name}" class="admSwitchInp"${attr(on, "checked")} /></label>`;
const money = (f, n) => Math.round(num(f[n].value.trim()) * 100) / 100;
const int = (f, n) => Math.round(num(f[n].value.trim()));

// Kiekviena grupė: pavadinimas, laukai (html), nuskaitymas (read → { next, errors }), santrauka „Daugiau“ ekrane
const SET_PAGES = {
  parduotuve: {
    title: "Parduotuvė",
    html: S => `${groupHTML(`${sfld("shop", "Pavadinimas", S.shop, { max: 40 })}${sfld("tagline", "Šūkis", S.tagline, { max: 160, ph: "Viena eilutė" })}`, { foot: "Šūkis - pradžios puslapyje ir paieškos sistemose." })}
${groupHTML(`${sfld("freeShippingFrom", "Nemokamai nuo, €", dec(S.freeShippingFrom), { mode: "decimal" })}${sfld("maxQty", "Daugiausia vnt. eilutėje", S.maxQty, { mode: "numeric" })}`, { head: "Krepšelis" })}`,
    read: f => {
      const next = { shop: f.shop.value.trim() || "Vaidore", tagline: f.tagline.value.trim(), freeShippingFrom: money(f, "freeShippingFrom"), maxQty: int(f, "maxQty") };
      return { next, errors: [!(next.freeShippingFrom >= 0) && "Nemokamo pristatymo riba - skaičius", !(next.maxQty >= 1) && "Daugiausia vienetų - bent 1"].filter(Boolean) };
    },
    sum: S => esc(S.shop || "")
  },
  // v33g: pristatymas pagal šalis (settings.zones). Kiekviena zona - šalys (ISO kodai), nemokamo pristatymo riba ir būdai
  // (vežėjas, kaina, trukmė d. d., ar galima kvepalams). Tuščia eilutė - naujas būdas / nauja zona. Seni shipping / countries
  // perrašomi iš Lietuvos zonos ir visų šalių (suderinamumui).
  pristatymas: {
    title: "Pristatymas ir grąžinimas",
    html: S => {
      const zones = [...zonesOf(S), { id: "", countries: [], freeFrom: "", methods: [] }];
      const ccName = cc => {
        try {
          return new Intl.DisplayNames(["lt-LT"], { type: "region" }).of(cc) || cc;
        } catch {
          return cc;
        }
      };
      return `${zones
        .map((z, i) => {
          const ms = [...z.methods, {}];
          return groupHTML(
            `${sfld(`z_cc_${i}`, "Šalys", (z.countries || []).join(", "), { ph: "LV, EE", max: 200 })}${sfld(`z_free_${i}`, "Nemokamai nuo, €", dec(z.freeFrom), { mode: "decimal" })}${ms
              .map(
                (m, j) => `<div class="axZoneM">${fieldHTML(
                  "Būdas",
                  `<select name="z_m_${i}_${j}"><option value="">-</option>${ZONE_METHODS.map(([v, l]) => `<option value="${v}"${`${m.carrier}.${m.kind}` === v ? " selected" : ""}>${l}</option>`).join("")}</select>`
                )}${sfld(`z_p_${i}_${j}`, "Kaina, €", m.price != null ? dec(m.price) : "", { mode: "decimal" })}${sfld(`z_d_${i}_${j}`, "Trukmė, d. d.", m.days || "", { ph: "2-4", max: 10 })}<label class="admCheck axCheckRow"><span>Galima siųsti kvepalus</span><input type="checkbox" name="z_k_${i}_${j}"${attr(m.perfume !== false, "checked")} /></label></div>`
              )
              .join("")}`,
            {
              head: esc(z.id ? (z.countries || []).map(ccName).join(", ") || "Zona" : "Nauja zona"),
              foot: z.id ? "" : "Įrašykite šalių kodus (pvz. NO, CH) ir bent vieną būdą."
            }
          );
        })
        .join("")}
${groupHTML(`${sfld("dispatch", "Išsiunčiame per", S.dispatch, { ph: "1-2 d. d.", max: 30 })}${sfld("returnDays", "Grąžinimas per, d.", S.returnDays, { mode: "numeric" })}`, { head: "Terminai" })}
<p class="igFoot">Šalių kodai - ISO (LT, LV, DE, GB…). Kvepaluose yra alkoholio: būdams, kurie kvepalų neveža (LP Express - taisyklės draudžia skysčius su daugiau nei 70 % alkoholio; lėktuvu - į Kiprą, Maltą), nuimkite „Galima siųsti kvepalus“ - kvepalams jie nebus siūlomi. Kainos - vežėjų tarifai su PVM mažai siuntai (iki 1 kg).</p>`;
    },
    read: (f, S, form) => {
      const errors = [];
      const seen = new Set();
      const zones = [];
      const n = zonesOf(S).length + 1;
      for (let i = 0; i < n; i++) {
        const countries = [...new Set(f[`z_cc_${i}`].value.toUpperCase().split(/[^A-Z]+/).filter(c => /^[A-Z]{2}$/.test(c)))];
        const methods = [];
        for (let j = 0; f[`z_m_${i}_${j}`]; j++) {
          const v = f[`z_m_${i}_${j}`].value;
          if (!v) continue;
          const [carrier, kind] = v.split(".");
          const price = money(f, `z_p_${i}_${j}`);
          if (!(price >= 0)) errors.push("Pristatymo kaina - skaičius");
          // Pastovus id (pirkėjų krepšeliuose): pagrindinis vežėjo būdas - vežėjo vardas, kitas - vežėjas-būdas (v33i)
          const id = kind === (carrier === "dpd" ? "courier" : "locker") ? carrier : `${carrier}-${kind}`;
          if (methods.some(m => m.id === id)) errors.push("Zonoje tas pats būdas - du kartus");
          methods.push({ id, carrier, kind, price, days: f[`z_d_${i}_${j}`].value.replace(/[^\d-]/g, ""), perfume: f[`z_k_${i}_${j}`].checked });
        }
        if (!countries.length && !methods.length) continue;
        if (!countries.length) errors.push("Zonai nurodykite šalis");
        if (!methods.length) errors.push(`Zonai ${countries.join(", ")} pridėkite bent vieną būdą`);
        for (const c of countries) {
          if (seen.has(c)) errors.push(`Šalis ${c} - keliose zonose`);
          seen.add(c);
        }
        const free = money(f, `z_free_${i}`);
        const old = zonesOf(S)[i];
        zones.push({ id: old?.id || countries.join("-").toLowerCase(), countries, freeFrom: free >= 0 ? free : S.freeShippingFrom, methods });
      }
      if (!zones.length) errors.push("Pridėkite bent vieną zoną");
      const lt = zones.find(z => z.countries.includes("LT")) || zones[0];
      const shipping = (lt?.methods || []).map(m => ({ id: m.id, name: ZONE_METHODS.find(x => x[0] === `${m.carrier}.${m.kind}`)?.[1] || m.id, price: m.price, days: m.days ? `${m.days} d. d.` : "" }));
      const next = { zones, shipping, countries: [...seen], freeShippingFrom: lt?.freeFrom ?? S.freeShippingFrom, dispatch: f.dispatch.value.trim(), returnDays: int(f, "returnDays") };
      if (!(next.returnDays >= 0)) errors.push("Grąžinimo terminas - skaičius");
      return { next, errors: [...new Set(errors)] };
    },
    sum: S => {
      const z = zonesOf(S);
      const c = z.reduce((k, x) => k + (x.countries || []).length, 0);
      return z.length ? `${plural(c, "šalis", "šalys", "šalių")} · ${plural(z.length, "zona", "zonos", "zonų")}` : "-";
    }
  },
  meginukai: {
    title: "Mėginukai ir pakavimas",
    html: S => {
      const d = S.discovery || {};
      const sc = S.sampleCredit || {};
      const g = S.gift || {};
      return `${groupHTML(`${sfld("discName", "Pavadinimas", d.name, { max: 40 })}${sfld("discCount", "Mėginukų, vnt.", d.count, { mode: "numeric" })}${sfld("discPrice", "Kaina, €", dec(d.price), { mode: "decimal" })}${sfld(
        "discText",
        "Aprašymas",
        d.text,
        { max: 200 }
      )}`, { head: "Atradimų rinkinys" })}
${groupHTML(`${sfld("scDays", "Kodas galioja, d.", sc.days, { mode: "numeric" })}${sfld("scMin", "Kodas - nuo, €", dec(sc.minOrder), { mode: "decimal" })}`, { head: "Mėginukų kodas", foot: "Mėginukų kaina grąžinama nuolaidos kodu kitam užsakymui." })}
${groupHTML(`${sswitch("giftOn", "Siūlyti krepšelyje", g.on !== false)}${sfld("giftPrice", "Kaina, €", dec(g.price), { mode: "decimal" })}${sfld("giftMax", "Rašteliukas, simb.", g.noteMax, { mode: "numeric" })}`, { head: "Dovanų pakavimas" })}`;
    },
    read: (f, S) => {
      const next = {
        discovery: { ...(S.discovery || {}), name: f.discName.value.trim(), count: int(f, "discCount"), price: money(f, "discPrice"), text: f.discText.value.trim() },
        sampleCredit: { ...(S.sampleCredit || {}), days: int(f, "scDays"), minOrder: money(f, "scMin") },
        gift: { ...(S.gift || {}), on: !!f.giftOn.checked, price: money(f, "giftPrice"), noteMax: int(f, "giftMax") }
      };
      return {
        next,
        errors: [
          !(next.discovery.count >= 2 && next.discovery.price > 0) && "Rinkinys - bent 2 mėginukai ir kaina",
          !(next.sampleCredit.days >= 1) && "Kodo galiojimas - bent 1 diena",
          !(next.gift.price >= 0 && next.gift.noteMax >= 10) && "Pakavimo kaina ir rašteliuko ilgis"
        ].filter(Boolean)
      };
    },
    sum: S => `Rinkinys ${eur(S.discovery?.price || 0)}`
  },
  imone: {
    title: "Įmonės rekvizitai",
    html: S => {
      const c = S.company || {};
      return groupHTML(
        `${sfld("coName", "Pavadinimas", unfilled(c.name), { ph: "UAB „…“" })}${sfld("coCode", "Įmonės kodas", unfilled(c.code))}${sfld("coVat", "PVM kodas", unfilled(c.vat), { ph: "Tuščia - ne PVM mokėtojas" })}${sfld(
          "coAddress",
          "Adresas",
          unfilled(c.address)
        )}${sfld("coPhone", "Telefonas", unfilled(c.phone), { type: "tel" })}${sfld("coEmail", "El. paštas", c.email, { type: "email" })}`,
        { foot: "Rodomi poraštėje, pirkimo sąlygose ir privatumo politikoje. Neužpildyti nerodomi." }
      );
    },
    read: (f, S) => {
      const v = n => f[n].value.trim();
      const next = {
        company: {
          ...(S.company || {}),
          name: v("coName") || "[Įmonės pavadinimas]",
          code: v("coCode") || "[Įmonės kodas]",
          vat: v("coVat"), // v39: tuščia - ne PVM mokėtojas (sąlygose „ne PVM mokėtojas“)
          address: v("coAddress") || "[Buveinės adresas]",
          phone: v("coPhone") || "[Telefonas]",
          email: v("coEmail")
        }
      };
      return { next, errors: [!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(next.company.email) && "Patikrinkite el. paštą"].filter(Boolean) };
    },
    sum: S => (Object.values(S.company || {}).some(v => /^\[.*\]$/.test(String(v))) ? `<span class="axWarn">Neužpildyta</span>` : esc(S.company?.name || ""))
  },
  // v39: Stripe Checkout parinktys (settings.payments) - serveris: payOpts (supabase/functions/_shared/shop.js)
  apmokejimas: {
    title: "Apmokėjimas ir PVM",
    html: S => {
      const p = S.payments || {};
      return `${groupHTML(`${sswitch("payAutoTax", "Stripe Tax - PVM pagal pirkėjo šalį", p.autoTax === true)}${sswitch("payInvoice", "Sąskaita faktūra (PDF) po apmokėjimo", p.invoice === true)}${sswitch("payTaxId", "Įmonės PVM kodo laukas", p.taxId !== false)}`, {
        head: "PVM ir dokumentai",
        foot: "Ne PVM mokėtojui - visi išjungti (PVM neskaičiuojamas, Stripe kvitas pakanka). Stripe Tax įjunkite tik tapę PVM mokėtoju, prieš tai Stripe → Tax užregistravę Lietuvą (ir OSS). Stripe Tax ir sąskaitos faktūros - Stripe mokesčiai (~0,5 % ir ~0,4 %)."
      })}
${groupHTML(`${sswitch("payExpress", "Apple Pay / Google Pay prekėse ir krepšelyje", p.express !== false)}${sswitch("payInShop", "Apmokėjimas pačioje parduotuvėje", p.inShop !== false)}${sfld("payPk", "Stripe viešas raktas", p.publishableKey || "", { max: 200, ph: "pk_live_…" })}`, {
  head: "Apmokėjimo langas",
  foot: "Apple Pay / Google Pay - mygtukai prekės puslapyje, mini krepšelyje ir krepšelyje (rodomi tik turintiems piniginę). „Apmokėjimas pačioje parduotuvėje“ - parduotuvės langas vietoj Stripe puslapio (išjungta - Stripe puslapis). Abiem reikia viešo rakto: Stripe → Developers → API keys → Publishable key (pk_live_…)."
})}
${groupHTML(sswitch("payTerms", "Privalomas sutikimas su sąlygomis", p.terms === true), {
  head: "Pirkimo sąlygos",
  foot: "Įjungus - žymimasis langelis Stripe lange (prieš tai Stripe → Settings → Public details įrašykite sąlygų adresą). Išjungus - po mygtuku tekstas su nuoroda į sąlygas."
})}`;
    },
    read: (f, S) => {
      const pk = f.payPk.value.trim();
      return {
        next: { payments: { ...(S.payments || {}), autoTax: f.payAutoTax.checked, invoice: f.payInvoice.checked, taxId: f.payTaxId.checked, terms: f.payTerms.checked, inShop: f.payInShop.checked, express: f.payExpress.checked, publishableKey: pk } },
        errors: [pk && !/^pk_(live|test)_[A-Za-z0-9]+$/.test(pk) && "Stripe viešas raktas prasideda pk_live_ (ne slaptas sk_ raktas)"].filter(Boolean)
      };
    },
    sum: S => [S.payments?.autoTax && "Stripe Tax", S.payments?.invoice && "sąskaitos"].filter(Boolean).join(", ") || "Kortelė, Apple Pay, Google Pay"
  },
  matavimas: {
    title: "Lankytojų matavimas",
    html: S => {
      const an = S.analytics || {};
      return groupHTML(`${sfld("plausible", "Plausible domenas", an.plausible, { ph: "vaidore.com" })}${sswitch("vercelAn", "Vercel Web Analytics", an.vercel)}`, {
        foot: "Be slapukų. Pakeitimai įsigalioja atnaujinus svetainę."
      });
    },
    read: (f, S) => ({ next: { analytics: { ...(S.analytics || {}), plausible: f.plausible.value.trim(), vercel: f.vercelAn.checked } }, errors: [] }),
    sum: S => (S.analytics?.plausible || S.analytics?.vercel ? "Įjungta" : "Išjungta")
  },
  // Vitrina
  korteles: {
    title: "Prekių kortelės",
    vitrina: true,
    html: S => {
      return `${groupHTML(`${sswitch("cardHeart", "Širdelė „Į mėgstamus“", S.cards?.heart !== false)}${sswitch("cardBadges", "Ženkliukai („Naujiena“, „Akcija“…)", S.cards?.badges !== false)}`, {
        foot: "Kortelės paveikslo kampe. Išjungus ženkliukus, nuolaida matoma iš raudonos kainos."
      })}
${groupHTML(sswitch("cardLow30", "Mažiausia kaina per 30 d.", S.cards?.low30 !== false), {
  head: "Kainos",
  foot: "Prekės puslapyje po akcijos kaina rodoma mažiausia kaina per 30 d. (Omnibus). Išjungus - nerodoma."
})}`;
    },
    read: (f, S) => ({
      next: { cards: { ...(S.cards || {}), heart: f.cardHeart.checked, badges: f.cardBadges.checked, low30: f.cardLow30.checked } },
      errors: []
    }),
    sum: S => [S.cards?.heart !== false && "širdelė", S.cards?.badges !== false && "ženkliukai", S.cards?.low30 !== false && "30 d. kaina"].filter(Boolean).join(", ") || "-"
  },
  // v74: originalai („Įkvėpta …“) - viena vieta visai parduotuvei (visos rinkos ir kalbos): pavadinimai, nuotraukos, pastaba
  originalai: {
    title: "Originalai („Įkvėpta …“)",
    vitrina: true,
    rebuild: true,
    html: S => {
      const ins = S.inspired || {};
      return `${groupHTML(`${sswitch("insPhoto", "Originalų nuotraukos", ins.photo !== false)}`, {
  head: "Nuotraukos",
  foot: "Išjungus originalų kvepalų nuotraukos dingsta visoje parduotuvėje: kortelėse, karuselėse, prekių ir rinkinių puslapiuose, meniu, paieškoje, „Apie mus“. Pavadinimai lieka. Nuotraukos įkeliamos Katalogas → Kvapai."
})}
${groupHTML(`${sswitch("insShow", "Rodyti originalų pavadinimus", ins.show !== false)}${sarea("insNote", "Pastaba apie prekių ženklus", ins.note, { rows: 3 })}`, {
  head: "Pavadinimai",
  foot: "Rodoma su priešdėliu: „Įkvėpta …“ (LT), „Inspired by …“ (EN), „Inspiracja …“ (PL). Išjungus - nerodomi nei pavadinimai, nei nuotraukos. Pastaba - prekės puslapyje."
})}`;
    },
    read: (f, S) => ({ next: { inspired: { ...(S.inspired || {}), show: f.insShow.checked, photo: f.insPhoto.checked, note: f.insNote.value.trim() } }, errors: [] }),
    sum: S => (S.inspired?.show === false ? "Išjungta" : S.inspired?.photo === false ? "Be nuotraukų" : "Su nuotraukomis")
  },
  istorija: {
    title: "Mūsų istorija",
    vitrina: true,
    html: S => {
      const st = S.story || {};
      return `${groupHTML(`${sfld("storyTitle", "Antraštė", st.title, { ph: "Mūsų istorija", max: 60 })}${sarea("storyText", "Tekstas", st.text, { rows: 8 })}`, {
        foot: "Pradžios puslapyje ir „Apie mus“. Tuščias tekstas - sekcija nerodoma."
      })}
<h2 class="igHead">Nuotrauka</h2><div class="ig axImgBox"><div class="admTaxoImg" id="storyImg"></div><label class="axRow admUpload">${glyph("upload")}<span class="axRowTxt"><b class="axLink">Įkelti nuotrauką</b></span><input type="file" accept="image/*" hidden data-story-img /></label></div>`;
    },
    read: (f, S, form, ctx) => ({ next: { story: { ...(S.story || {}), title: f.storyTitle.value.trim(), text: f.storyText.value.trim(), image: ctx.storyImage } }, errors: [] }),
    sum: S => (S.story?.text ? esc(S.story.title || "Mūsų istorija") : "Nerodoma")
  }
};

async function loadSettings() {
  const [rows] = await Promise.all([sbRest("settings?select=data&id=eq.1"), mkLoadAll().catch(() => null)]);
  // v71: rinkos ekrane - kaip mato pasirinkta rinka (juodraštis, jei yra)
  return mkView({ ...VD.SET, ...(rows?.[0]?.data || {}) });
}
async function renderSettings(main, param, seq) {
  if (!SET_PAGES[param] || SET_PAGES[param].vitrina) return navigate(SET_PAGES[param]?.vitrina ? `admin/vitrina/${param}` : "admin/daugiau", { replace: true });
  return renderSettingsPage(main, param, seq, hubBack());
}
// Viena nustatymų grupė (ir Vitrinos „Prekių kortelės“, „Mūsų istorija“)
async function renderSettingsPage(main, key, seq, back) {
  const P = SET_PAGES[key];
  main.innerHTML = pageHTML({ title: P.title, back, body: loading(5) });
  const S = await loadSettings();
  if (stale(seq)) return;
  const ctx = { storyImage: S.story?.image || "" };
  main.innerHTML = pageHTML({
    title: P.title,
    back,
    actions: saveBtn({ form: "setForm" }),
    body: `<form class="admForm admSettings" id="setForm" data-set="${key}" novalidate><p class="formErr axErr" role="alert" hidden></p>${P.html(S)}</form>`,
    cls: "axNarrow"
  });
  hydrateIcons(main);
  const form = $("#setForm", main);
  const paintStory = () => {
    const box = $("#storyImg", form);
    if (box) box.innerHTML = ctx.storyImage ? `<img src="${esc(ctx.storyImage)}" alt="" /><button class="roundBtn" type="button" data-story-rm aria-label="Pašalinti nuotrauką">${glyph("trash")}</button>` : "";
  };
  paintStory();
  form.addEventListener("input", () => (A.dirty = true));
  form.addEventListener("change", async e => {
    A.dirty = true;
    if (!e.target.matches("[data-story-img]")) return;
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const lab = e.target.closest("label");
    lab.classList.add("loading");
    try {
      [ctx.storyImage] = await uploadImages([file], "istorija");
      paintStory();
    } catch (err) {
      toast(errText(err), { icon: "info" });
    } finally {
      lab.classList.remove("loading");
    }
  });
  form.addEventListener("click", e => {
    if (e.target instanceof Element && e.target.closest("[data-story-rm]")) {
      ctx.storyImage = "";
      paintStory();
      A.dirty = true;
    }
  });
  form.addEventListener("submit", e => {
    e.preventDefault();
    busy($('.axSave[form="setForm"]', main), async () => {
      const { next, errors } = P.read(form.elements, S, form, ctx);
      showFormErr(form, errors);
      if (errors.length) return;
      Object.assign(S, await saveSettingsPatch(next));
      await catalogChanged(`${P.title}: išsaugota`);
      if (P.rebuild) rebuildSite(); // v74: statiniai puslapiai iškart su nauju nustatymu
    });
  });
}

// ── Daugiau ──────────────────────────────────────────
async function renderMore(main, _param, seq) {
  const email = VD.auth.user?.email || "";
  const paint = S =>
    pageHTML({
      title: "Daugiau",
      cls: "axNarrow",
      body: `${findBarHTML()}<a class="axMe" href="./" data-nav><span class="axMeAva">${esc((email[0] || "V").toUpperCase())}</span><span class="axRowTxt"><b>${esc(VD.SET.shop || "Vaidore")}</b><small>${esc(email)} · administratorius</small></span><span class="axChev">${glyph("ext")}</span></a>
${groupHTML(
        [
          navRow({ href: "admin/atsiliepimai", ico: "star", title: "Atsiliepimai", sub: "Peržiūra ir paskelbimas", count: "reviews", attrs: 'data-more="reviews"' }),
          navRow({ href: "admin/laukia", ico: "bell", title: "Laukiantys", sub: "„Pranešti, kai bus“", count: "restock", attrs: 'data-more="restock"' })
        ].join(""),
        { head: "Klientai" }
      )}
${groupHTML(
  Object.entries(SET_PAGES)
    .filter(([, P]) => !P.vitrina)
    .map(([k, P]) => {
      const g = SET_GROUPS.find(x => x[0] === k) || [];
      return navRow({ href: `admin/nustatymai/${k}`, ico: g[2] || "gear", tone: g[3], title: P.title, sub: S ? P.sum(S) : "" });
    })
    .join(""),
  { head: "Nustatymai" }
)}
${groupHTML(
  [
    navRow({ href: "admin/rinkos", ico: "globe", tone: "teal", title: "Rinkos", sub: "vaidore.lt · vaidore.com · vaidore.co.uk" }),
    navRow({ href: "admin/zurnalas", ico: "clock", title: "Žurnalas", sub: "Kas, kada ir ką pakeitė" }),
    navRow({ button: true, attrs: "data-adm-rebuild", ico: "upload", title: "Atnaujinti svetainę", sub: "Paieškos sistemų puslapiai - po 1-2 min." }),
    navRow({ href: "./", ico: "eye", title: "Peržiūrėti parduotuvę" })
  ].join(""),
  { head: "Svetainė" }
)}
${groupHTML(`<button class="axRow danger" type="button" data-logout>${icoHTML("logout", "red")}<span class="axRowTxt"><b>Atsijungti</b></span></button>`)}`
    });
  main.innerHTML = paint(null);
  hydrateIcons(main);
  const S = await loadSettings().catch(() => null);
  if (stale(seq) || !S) return;
  main.innerHTML = paint(S);
  hydrateIcons(main);
}
