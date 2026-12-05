// 23 - Augimo įrankiai (v71, admin/augimas[/<įrankis>]?rinka=<kodas>): pardavimus didinantys parduotuvės, matavimo ir
// laiškų įrankiai - kiekvienai rinkai atskirai (settings.data.growth.markets[<kodas>] = { tools: { <id>: { on, ...laukai } },
// ids: { ga4, metaPixel, googleAds, googleAdsLabel } }). Kaip iOS „Nustatymai“: sąraše jungikliai įsigalioja iškart,
// įrankio ekrane - kaip veikia, kodėl didina pardavimus, ką reikia padaryti (su gyva patikra) ir laukai („Išsaugoti“).
// Parduotuvėje - 42-growth.js (programėlė), src/public/growth.js (matavimas ir slapukų sutikimas), serveryje -
// supabase/functions/_shared/growth.js, surinkime - tools/growth-build.mjs.
const GR_DEF = () => VD.GROWTH_DEF || {};
// Rinkos: lentelė markets (rinkų svetainės); kol jos nėra - trys numatytosios, dabartinė svetainė - „eu“
const GR_MARKETS_DEF = [
  { code: "eu", name: "Europa", domain: "vaidore.com" },
  { code: "lt", name: "Lietuva", domain: "vaidore.lt" },
  { code: "uk", name: "Jungtinė Karalystė", domain: "vaidore.co.uk" },
  { code: "pl", name: "Lenkija", domain: "vaidore.pl", locales: ["pl", "en"] }
];
const grState = { markets: null, status: null, statusAt: 0 };
async function grMarkets() {
  if (grState.markets) return grState.markets;
  try {
    const rows = await sbRest("markets?select=code,name,domain,active,locales&order=sort");
    grState.markets = rows?.length
      ? rows.map(r => ({ code: r.code, name: r.name || r.code.toUpperCase(), domain: r.domain || "", off: r.active === false, locales: Array.isArray(r.locales) ? r.locales : undefined }))
      : GR_MARKETS_DEF;
  } catch {
    grState.markets = GR_MARKETS_DEF;
  }
  return grState.markets;
}
async function grStatus(force = false) {
  if (!force && grState.status && Date.now() - grState.statusAt < 60000) return grState.status;
  try {
    grState.status = await shopAdmin({ action: "growth-status" });
  } catch {
    grState.status = { unknown: true };
  }
  grState.statusAt = Date.now();
  return grState.status;
}
const grHere = () => VD.growthMarket?.() || "eu";
const grSite = m => (m?.domain ? `https://${m.domain}` : location.origin + (document.querySelector("base")?.getAttribute("href") || "/").replace(/\/$/, ""));
const grCfg = (S, code) => S?.growth?.markets?.[code] || {};
const grTool = (S, code, id) => ({ ...(GR_DEF()[id] || {}), ...(grCfg(S, code).tools?.[id] || {}) });
const grOn = (S, code, id) => grTool(S, code, id).on === true;
const grId = (S, code, k) => String(grCfg(S, code).ids?.[k] || "").trim();

// ── Įrankiai: aprašai, laukai, patikros ───────────────
// check(ctx) → [{ ok, text, href? }] - „Ką reikia padaryti“ žingsniai su gyva patikra (ok: true / false / null - patikrinti negalima)
const GR_GROUPS = [
  ["first", "Pirmas įspūdis", "Ką pirkėjas pamato per pirmas sekundes"],
  ["buy", "Pirkimas", "Mažiau abejonių ir didesnis krepšelis"],
  ["ads", "Matavimas ir reklama", "Kad reklama pasiektų pirkėjus ir matytų pardavimus"],
  ["mail", "Laiškai, kurie parduoda", "Siunčiami automatiškai, kiekvienam - po vieną kartą"]
];
const GR_TOOLS = [
  {
    id: "usp",
    group: "first",
    ico: "check-circle",
    tone: "green",
    name: "Vertės eilutė",
    sub: "Trys priežastys pirkti po pagrindine nuotrauka",
    how: "Po pagrindine pradžios nuotrauka - plona eilutė su trimis trumpais teiginiais ir piktogramomis (telefone - trys stulpeliai, kompiuteryje - viena eilutė). Numatyti teiginiai skaičiuojami patys: kiek kategorijų turite, per kiek išsiunčiate, nuo kokios sumos pristatymas nemokamas. Galite įrašyti savo.",
    why: "Naujas lankytojas per 3-5 sekundes nusprendžia, ar likti. Aiškiai matomas greitas išsiuntimas ir nemokamo pristatymo riba mažina išėjimų skaičių ir padrąsina įsidėti pirmą prekę.",
    fields: S => [
      ...[0, 1, 2].map(i => ({ k: `lt${i}`, label: `LT ${i + 1}`, ph: VD.gUspDefaults?.()[i] || "", max: 60 })),
      ...[0, 1, 2].map(i => ({ k: `en${i}`, label: `EN ${i + 1}`, ph: "", max: 60, en: true }))
    ],
    get: (t, k) => (k.startsWith("en") ? t.en?.[+k[2]] : t.lt?.[+k[2]]) || "",
    set: (t, k, v) => {
      const lg = k.slice(0, 2);
      t[lg] = [...(t[lg] || ["", "", ""])];
      t[lg][+k[2]] = v;
    },
    foot: "Tuščias laukas - numatytas tekstas (pilkas). {n}, {d}, {price} - kategorijų skaičius, išsiuntimo laikas ir nemokamo pristatymo riba.",
    preview: true
  },
  {
    id: "social",
    group: "first",
    ico: "instagram",
    tone: "pink",
    name: "Socialiniai tinklai",
    sub: "Instagram, Facebook, TikTok nuorodos poraštėje",
    how: "Poraštėje, po kontaktais - apvalūs Instagram, Facebook ir TikTok mygtukai. Rodomi tik tie tinklai, kurių nuorodą įrašėte.",
    why: "Gyvi socialiniai tinklai - pasitikėjimo ženklas mažai žinomai parduotuvei: pirkėjas mato tikrus žmones ir tikras nuotraukas. Ateinantys iš reklamos dažnai patikrina profilį prieš pirkdami.",
    fields: () => [
      { k: "instagram", label: "Instagram", ph: "https://instagram.com/vaidore", type: "url", max: 200 },
      { k: "facebook", label: "Facebook", ph: "https://facebook.com/vaidore", type: "url", max: 200 },
      { k: "tiktok", label: "TikTok", ph: "https://tiktok.com/@vaidore", type: "url", max: 200 }
    ],
    check: ({ t }) => [{ ok: ["instagram", "facebook", "tiktok"].some(k => /^https:\/\/\S+$/.test(String(t[k] || ""))), text: "Įrašykite bent vieną nuorodą (prasideda https://)" }]
  },
  {
    id: "cardSize",
    group: "first",
    ico: "tag",
    tone: "purple",
    name: "Talpa prie kainos",
    sub: "Kortelėse šalia kainos - „175 g“, „100 ml“",
    how: "Prekių kortelėse (pradžioje, kataloge) šalia kainos parodoma talpa ar svoris, pagal kurį ta kaina.",
    why: "Pirkėjas iškart supranta, ką gauna už kainą, ir lengviau palygina prekes - mažiau spustelėjimų „tik pažiūrėti“, daugiau apsisprendimų iš sąrašo."
  },
  {
    id: "stickyBuy",
    group: "buy",
    ico: "bag",
    tone: "black",
    name: "„Į krepšelį“ visada po ranka",
    sub: "Telefone pirkimo juosta apačioje - nuo pat pradžių",
    how: "Telefone prekės puslapio apačioje prilipusi juosta su kaina ir „Į krepšelį“ matoma nuo pirmos sekundės (išjungus - tik praslinkus pagrindinį mygtuką). Kompiuteryje niekas nesikeičia.",
    why: "Didžioji dalis pirkėjų naršo telefonu ir skaito aprašymą, natas, atsiliepimus. Kai pirkimo mygtukas visada po nykščiu, nereikia grįžti į viršų - daugiau prekių įdedama į krepšelį."
  },
  {
    id: "miniUpsell",
    group: "buy",
    ico: "spark",
    tone: "gold",
    name: "Pasiūlymas krepšelyje",
    sub: "Viena tinkanti prekė su „+“ šoniniame krepšelyje",
    how: "Šoniniame (mini) krepšelyje po prekėmis - viena prekė, kurią galima įdėti vienu „+“: pirmiausia pigiausia to paties kvapo kita forma (pvz. prie žvakės - automobilio kvapas), jei tokios nėra - viena iš populiariausių. Rodoma tik turima prekė, kurios krepšelyje dar nėra.",
    why: "Pirkėjas, kuris jau nusprendė pirkti, lengviausiai prideda dar vieną nebrangią to paties kvapo prekę - auga vidutinis krepšelis ir dažniau pasiekiama nemokamo pristatymo riba."
  },
  {
    id: "tags",
    group: "ads",
    ico: "chart",
    tone: "orange",
    name: "Pardavimų matavimas",
    sub: "GA4, Google Ads, Meta Pixel - su slapukų sutikimu",
    build: true,
    how: "Parduotuvė perduoda įvykius „Peržiūrėjo prekę“, „Įdėjo į krepšelį“, „Pradėjo apmokėjimą“, „Nupirko“ (su suma ir prekėmis), „Užsiprenumeravo“ į Google Analytics 4, Google Ads ir Meta (Facebook / Instagram). Lankytojui apačioje rodoma slapukų juosta (ne iššokantis langas): „Priimti visus“, „Tik būtini“, „Nustatymai“. Kol nesutinka - nieko nesiunčiama (Google Consent Mode v2, „Pagrindinis“ režimas). „Išplėstinis“ režimas Google leidžia siųsti anoniminius signalus be slapukų - tikslesni modeliuoti duomenys.",
    why: "Be pardavimų matavimo reklama „skraido aklai“: Google ir Meta nežino, kas perka, todėl negali rasti panašių pirkėjų. Su „Nupirko“ įvykiu reklamos algoritmai optimizuoja pardavimams, o ne paspaudimams - ta pati reklamos suma atneša daugiau užsakymų.",
    fields: () => [
      { k: "ids.ga4", label: "GA4 matavimo ID", ph: "G-XXXXXXXXXX", max: 20, re: /^G-[A-Z0-9]{4,}$/i, err: "GA4 ID - G-XXXXXXXXXX" },
      { k: "ids.metaPixel", label: "Meta Pixel ID", ph: "123456789012345", mode: "numeric", max: 20, re: /^\d{6,20}$/, err: "Meta Pixel ID - tik skaitmenys" },
      { k: "ids.googleAds", label: "Google Ads ID", ph: "AW-123456789", max: 20, re: /^AW-\d{5,}$/i, err: "Google Ads ID - AW-123456789" },
      { k: "ids.googleAdsLabel", label: "Google Ads konversijos žyma", ph: "AbCdEfGh123", max: 40, re: /^[\w-]{4,}$/, err: "Konversijos žyma - raidės ir skaičiai" },
      { k: "consent", label: "Google sutikimo režimas", kind: "select", opts: [["basic", "Pagrindinis"], ["advanced", "Išplėstinis"]] }
    ],
    foot: "Sutikimo režimas: „Pagrindinis“ - be sutikimo Google neįkeliamas visai; „Išplėstinis“ - be sutikimo siunčiami tik anoniminiai signalai be slapukų. ID randami: GA4 - Administravimas → Duomenų srautai; Meta - Events Manager → Duomenų šaltiniai; Google Ads - Tikslai → Konversijos → žyma (send_to: AW-…/žyma). Įsigalioja iškart, statiniai puslapiai - po svetainės atnaujinimo (paleidžiama automatiškai).",
    check: ({ S, m }) => [
      { ok: !!(grId(S, m, "ga4") || grId(S, m, "metaPixel") || grId(S, m, "googleAds")), text: "Įrašykite bent vieną ID (GA4, Meta Pixel ar Google Ads)" },
      ...(grId(S, m, "googleAds") ? [{ ok: !!grId(S, m, "googleAdsLabel"), text: "Google Ads pirkimo konversijai įrašykite žymą (label)" }] : []),
      { ok: null, text: "Privatumo politikoje paminėkite Google Analytics, Google Ads ir Meta slapukus" }
    ]
  },
  {
    id: "capi",
    group: "ads",
    ico: "shield",
    tone: "indigo",
    name: "Meta Conversions API",
    sub: "Pirkimai į Meta tiesiai iš serverio",
    server: true,
    how: "Kai užsakymas apmokamas, serveris pats praneša Meta apie pirkimą (suma, prekės, užšifruotas el. paštas ir telefonas). Tas pats įvykio numeris kaip naršyklės pikselio, todėl Meta jo nesuskaičiuoja dukart. Siunčiama tik tiems pirkėjams, kurie sutiko su rinkodaros slapukais.",
    why: "Naršyklės pikselį blokuoja „Safari“ apsauga, reklamų blokatoriai ir „iOS“ - dalis pirkimų Meta nepasiekia. Serverio įvykiai sugrąžina 10-30 % „pamestų“ konversijų: reklama geriau mokosi ir pigiau kainuoja vienas pirkimas.",
    fields: () => [{ k: "test", label: "Test event code", ph: "TEST12345 (tik tikrinant)", max: 30 }],
    foot: "Test event code - iš Meta Events Manager → Test events; patikrinę - ištrinkite.",
    check: ({ S, m, st }) => [
      { ok: grOn(S, m, "tags") && !!grId(S, m, "metaPixel"), text: "Įjunkite „Pardavimų matavimas“ su Meta Pixel ID", href: grHref("tags", m) },
      { ok: st.unknown ? null : !!st.capi, text: "Supabase → Edge Functions → Secrets: META_CAPI_TOKEN (Events Manager → Settings → Conversions API → Generate access token)" }
    ]
  },
  {
    id: "feed",
    group: "ads",
    ico: "grid",
    tone: "teal",
    name: "Prekių srautas Google ir Meta",
    sub: "Google Shopping, Meta katalogas - automatiškai",
    build: true,
    how: "Kiekvieną kartą atnaujinant svetainę sukuriamas prekių sąrašas (XML): kiekviena talpa - atskira prekė su kaina, sena kaina, likučiu, nuotraukomis ir Google kategorija. Google Merchant Center ir Meta Commerce Manager jį pasiima patys kasdien - kainos ir likučiai visada teisingi.",
    why: "Google Shopping ir nemokami Google „Produktų“ rezultatai rodo prekę su nuotrauka ir kaina - tokie paspaudimai perka dažniau nei teksto reklama. Meta katalogas leidžia rodyti dinaminę reklamą: žmogui, žiūrėjusiam žvakę, - būtent tą žvakę.",
    fields: () => [{ k: "brands", label: "Originalų pavadinimai aprašyme", kind: "switch" }],
    foot: "Rekomenduojama išjungta: kitų prekių ženklų pavadinimai reklamoje gali pažeisti prekių ženklų teises, o Google gali atmesti prekes.",
    // v73: srautas kiekviena rinkos kalba (Lenkija - google-pl.xml ir google-en.xml)
    links: ({ mk }) =>
      (Array.isArray(mk?.locales) && mk.locales.length ? mk.locales : ["lt", "en"]).map(l => [
        `${grSite(mk)}/feed/${l === "lt" ? "google.xml" : `google-${l}.xml`}`,
        { lt: "Lietuviškas srautas", en: "Angliškas srautas (kai EN viešas)", pl: "Lenkiškas srautas" }[l] || `Srautas (${l.toUpperCase()})`
      ]),
    check: () => [
      { ok: null, text: "Google Merchant Center → Produktai → Pridėti produktų šaltinį → „Pridėti produktus iš failo“ → nuoroda aukščiau (kasdien)" },
      { ok: null, text: "Meta Commerce Manager → Katalogas → Duomenų šaltiniai → Duomenų srautas → ta pati nuoroda" }
    ]
  },
  {
    id: "recovery",
    group: "mail",
    ico: "refresh",
    tone: "blue",
    name: "Nebaigto apmokėjimo laiškas",
    sub: "Grįžti į apmokėjimą vienu paspaudimu",
    server: true,
    how: "Jei pirkėjas Stripe lange įvedė el. paštą, pažymėjo sutikimą gauti pasiūlymus, bet nesumokėjo, - po 35 min. (kai apmokėjimo langas baigia galioti) gauna laišką su prekėmis ir nuoroda grįžti į tą patį apmokėjimą (galioja 30 d.). Jei vėliau nupirko - laiškas nesiunčiamas. Kiekviename laiške - nuoroda atsisakyti.",
    why: "Apie 70 % apmokėjimų nutraukiama (blaškymasis, „nupirksiu vakare“). Vienas priminimas susigrąžina 5-10 % jų - tai pigiausi pardavimai, nes pirkėjas jau buvo apsisprendęs.",
    check: ({ st }) => [
      { ok: st.unknown ? null : !!st.resend, text: "Laiškų siuntimas prijungtas (Supabase paslaptis RESEND_API_KEY)" },
      { ok: null, text: "Stripe → Developers → Webhooks → jūsų adresas → pridėkite įvykį checkout.session.expired" }
    ]
  },
  {
    id: "welcome",
    group: "mail",
    ico: "mail",
    tone: "blue",
    name: "Sveikinimo nuolaida",
    sub: "Kodas naujienlaiškio sveikinimo laiške",
    server: true,
    how: "Po prenumeratos forma poraštėje parašoma, kokią nuolaidą gaus užsiprenumeravęs (pvz. „-10 % pirmam užsakymui“), o sveikinimo laiške - kodas. Kodas imamas iš pasirinktos nuolaidos (skyrius „Nuolaidos“), todėl jo galiojimą, ribą ir sąlygas tvarkote ten; parduotuvėje kodas nematomas.",
    why: "Nuolaida už prenumeratą - stipriausias būdas surinkti el. paštus: tie žmonės grįžta ir perka iš naujienlaiškio. Pirmo pirkimo nuolaida padeda apsispręsti nežinomai parduotuvei.",
    fields: ctx => [{ k: "promo", label: "Nuolaida (su kodu)", kind: "select", opts: [["", "- pasirinkite -"], ...(ctx.promos || []).filter(r => r.code).map(r => [r.id, `${r.code} · ${r.label || r.name || PROMO_KIND_NAME[r.kind] || ""}`])] }],
    foot: "Neturite kodo? Rinkodara → Nuolaidos → Nauja nuolaida → „Nuolaida %“ su kodu (pvz. SVEIKI10, riba - vienas kartas pirkėjui).",
    check: ({ t, promos, st }) => {
      const pr = (promos || []).find(r => r.id === t.promo);
      return [
        { ok: !!pr, text: "Pasirinkite nuolaidą su kodu", href: "admin/nuolaidos/nauja" },
        ...(pr ? [{ ok: promoStatus(pr).g === "live", text: `Nuolaida ${pr.code} galioja (dabar: ${promoStatus(pr).text.toLowerCase()})`, href: `admin/nuolaidos/${pr.id}` }] : []),
        { ok: st.unknown ? null : !!st.resend, text: "Laiškų siuntimas prijungtas (RESEND_API_KEY)" }
      ];
    }
  },
  {
    id: "reviewAsk",
    group: "mail",
    ico: "star",
    tone: "yellow",
    name: "Prašymas parašyti atsiliepimą",
    sub: "Praėjus kelioms dienoms po išsiuntimo",
    server: true,
    how: "Praėjus nustatytam dienų skaičiui po to, kai užsakymą pažymite „Išsiųsta“, pirkėjas gauna laišką su pirktomis prekėmis ir mygtuku „Parašyti atsiliepimą“ - jis atidaro prekės puslapį su jau atverta forma. Vienas laiškas užsakymui; atsisakiusiems nesiunčiama.",
    why: "Atsiliepimai - stipriausias įrodymas naujam pirkėjui, o be prašymo juos rašo mažiau nei 1 % pirkėjų. Su vienu priminimu - 5-15 %. Daugiau atsiliepimų - daugiau pirkimų ir žvaigždutės Google paieškoje.",
    fields: () => [{ k: "days", label: "Po išsiuntimo, d.", ph: "10", mode: "numeric", max: 3, num: [2, 60] }],
    check: ({ st }) => grMailChecks(st)
  },
  {
    id: "refill",
    group: "mail",
    ico: "drop",
    tone: "pink",
    name: "Priminimas papildyti",
    sub: "Kai kvapas tikriausiai baigiasi",
    server: true,
    how: "Kiekvienai kategorijai - kiek dienų paprastai užtenka (pvz. aliejaus - 28, žvakės - 45). Tiek praėjus nuo pirkimo, pirkėjas gauna laišką „Laikas papildyti?“ su pirktomis prekėmis. Nesiunčiama, jei prekė išparduota, jei pirkėjas jau nupirko ją dar kartą ar atsisakė laiškų. Vienas laiškas užsakymui.",
    why: "Namų kvapai baigiasi - tai pasikartojantys pirkimai. Laiku primintas papildymas grąžina pirkėją pas jus, o ne į kitą parduotuvę, ir kainuoja nulį reklamos.",
    fields: () =>
      Object.keys(GR_DEF().refill?.days || {})
        .filter(ty => VD.TYPES?.some?.(x => x.id === ty) ?? true)
        .map(ty => ({ k: `days.${ty}`, label: `${(VD.TYPES || []).find?.(x => x.id === ty)?.name || ty}, d.`, ph: String(GR_DEF().refill.days[ty]), mode: "numeric", max: 3, num: [7, 365] })),
    foot: "Tuščias laukas - numatyta trukmė. 0 - šiai kategorijai nesiųsti.",
    check: ({ st }) => grMailChecks(st)
  }
];
const GR_BY_ID = new Map(GR_TOOLS.map(x => [x.id, x]));
const grHref = (id, m) => `admin/augimas${id ? `/${id}` : ""}?rinka=${encodeURIComponent(m)}`;
function grMailChecks(st) {
  const last = st.cron?.created_at ? new Date(st.cron.created_at).getTime() : 0;
  return [
    { ok: st.unknown ? null : !!st.resend, text: "Laiškų siuntimas prijungtas (RESEND_API_KEY)" },
    { ok: st.unknown ? null : last > Date.now() - 3 * 36e5, text: last ? `Kas valandą vykdoma užduotis paskutinį kartą veikė ${fmtDateTime(st.cron.created_at)}` : "Kas valandą vykdoma užduotis dar neveikė - GitHub → Actions → „Augimo laiškai“ (įsijungia po sujungimo į main)" }
  ];
}
// Laukas: „ids.ga4“ → grCfg.ids.ga4, „days.zvakes“ → tool.days.zvakes, kitaip → tool[k]
function grGet(S, m, tool, f) {
  const t = grTool(S, m, tool.id);
  if (tool.get) return tool.get(t, f.k);
  if (f.k.startsWith("ids.")) return grCfg(S, m).ids?.[f.k.slice(4)] ?? "";
  if (f.k.startsWith("days.")) return grCfg(S, m).tools?.[tool.id]?.days?.[f.k.slice(5)] ?? "";
  return t[f.k] ?? "";
}

// ── Išsaugojimas: tik vienos rinkos dalis, sujungiama su naujausia versija bazėje ──
async function grSave(m, mutate) {
  const [cur] = (await sbRest("settings?select=data&id=eq.1")) || [];
  const growth = structuredClone(cur?.data?.growth || {});
  growth.markets ||= {};
  const mk = (growth.markets[m] ||= {});
  mk.tools ||= {};
  mk.ids ||= {};
  mutate(mk);
  growth.updated = new Date().toISOString();
  const S = await saveSettingsPatch({ growth });
  await VD.refreshCatalog({ rerender: false }).catch(() => {});
  return S;
}

// ── Ekranai ───────────────────────────────────────────
async function renderGrowth(main, param, seq) {
  const qs = new URLSearchParams(location.search);
  const markets = await grMarkets();
  const m = markets.some(x => x.code === qs.get("rinka")) ? qs.get("rinka") : markets.some(x => x.code === grHere()) ? grHere() : markets[0].code;
  if (param && GR_BY_ID.has(param)) return renderGrowthTool(main, GR_BY_ID.get(param), m, markets, seq);
  if (param) return navigate(grHref("", m), { replace: true });
  return renderGrowthList(main, m, markets, seq);
}
const grMarketSeg = (markets, m, id = "") =>
  `<nav class="axSeg grSeg" aria-label="Rinka">${markets
    .map(x => `<a href="${esc(grHref(id, x.code))}" data-nav role="tab" aria-selected="${x.code === m}">${esc(x.name)}${x.code === grHere() ? ` <small>ši svetainė</small>` : ""}</a>`)
    .join("")}</nav>`;
const grMarketLine = mk => `<p class="grMk">${glyph("globe")}<span>${esc(mk.domain || mk.name)}${mk.code === grHere() ? " · ši svetainė" : ""}${mk.off ? " · rinka dar neaktyvi" : ""}</span></p>`;

async function renderGrowthList(main, m, markets, seq) {
  const mk = markets.find(x => x.code === m);
  const back = hubBack();
  const paint = (S, st, promos) => {
    const ctx = { S, m, mk, st: st || { unknown: true }, promos };
    const on = GR_TOOLS.filter(x => S && grOn(S, m, x.id));
    const todo = S
      ? on.flatMap(x => (x.check?.({ ...ctx, t: grTool(S, m, x.id) }) || []).filter(c => c.ok === false).map(c => ({ ...c, tool: x })))
      : [];
    const ring = `<div class="grSum"><div class="grRing" style="--p:${S ? Math.round((on.length / GR_TOOLS.length) * 100) : 0}"><b>${S ? on.length : "-"}</b><small>iš ${GR_TOOLS.length}</small></div><div class="grSumTxt"><b>${
      !S ? "Įkeliama…" : on.length ? `Įjungta: ${plural(on.length, "įrankis", "įrankiai", "įrankių")}` : "Nė vienas įrankis neįjungtas"
    }</b><small>${S ? (todo.length ? `Liko sutvarkyti: ${todo.length}` : on.length ? "Viskas paruošta" : "Pradėkite nuo „Pirmas įspūdis“ ir „Pirkimas“ - jiems nieko nereikia") : ""}</small></div></div>`;
    const todoRows = todo.length
      ? groupHTML(
          todo
            .slice(0, 6)
            .map(c => navRow({ href: c.href || grHref(c.tool.id, m), lead: icoHTML(c.tool.ico, c.tool.tone), title: esc(c.tool.name), sub: esc(c.text), value: `<span class="grDot warn" aria-label="Reikia sutvarkyti"></span>` }))
            .join(""),
          { head: "Reikia dėmesio" }
        )
      : "";
    const groups = GR_GROUPS.map(([g, title, line]) =>
      groupHTML(
        GR_TOOLS.filter(x => x.group === g)
          .map(x => {
            const isOn = S && grOn(S, m, x.id);
            const warn = isOn && (x.check?.({ ...ctx, t: grTool(S, m, x.id) }) || []).some(c => c.ok === false);
            return `<div class="axRow grRow${isOn ? " on" : ""}"><a class="grRowLink" href="${esc(grHref(x.id, m))}" data-nav>${icoHTML(x.ico, x.tone)}<span class="axRowTxt"><b>${esc(x.name)}${warn ? ` <span class="grDot warn" aria-label="Reikia sutvarkyti"></span>` : ""}</b><small>${esc(x.sub)}</small></span><span class="axChev">${glyph(
              "chev-right"
            )}</span></a><input type="checkbox" class="admSwitchInp" data-gr-toggle="${x.id}" aria-label="${esc(x.name)}"${attr(isOn, "checked")}${attr(!S, "disabled")} /></div>`;
          })
          .join(""),
        { head: esc(title), foot: esc(line) }
      )
    ).join("");
    return pageHTML({
      title: "Augimo įrankiai",
      back,
      sub: "Kiekvienai rinkai atskirai. Jungikliai įsigalioja iškart; paspaudę įrankį - kaip veikia ir ką padaryti.",
      actions: barBtn("copy", "Kopijuoti iš kitos rinkos", "data-gr-copy"),
      head: `${grMarketSeg(markets, m)}${grMarketLine(mk)}`,
      cls: "axNarrow grPage",
      body: `${ring}${todoRows}${groups}<p class="igFoot grFoot">Paleidimas ir patikra: įjunkite, atidarykite parduotuvę naršyklės privačiame lange. Matavimą tikrinkite GA4 → Realiu laiku, Meta → Test events.</p>`
    });
  };
  main.innerHTML = paint(null, null, null);
  hydrateIcons(main);
  const [S, st, promos] = await Promise.all([loadSettings(), grStatus(), loadPromos().catch(() => [])]);
  if (stale(seq)) return;
  let cur = S;
  const repaint = () => {
    const y = main.scrollTop;
    main.innerHTML = paint(cur, st, promos);
    hydrateIcons(main);
    main.scrollTop = y;
  };
  repaint();
  main.addEventListener("change", e => {
    const sw = e.target instanceof Element && e.target.closest("[data-gr-toggle]");
    if (!sw) return;
    grToggle(sw, m, mk, async next => {
      cur = next;
      if (!stale(seq)) repaint();
    });
  });
  main.addEventListener("click", async e => {
    if (!(e.target instanceof Element) || !e.target.closest("[data-gr-copy]")) return;
    const from = await actionSheet({
      title: `Kopijuoti į „${mk.name}“`,
      text: "Įrankių nustatymai ir ID bus perrašyti kitos rinkos nustatymais.",
      actions: markets.filter(x => x.code !== m).map(x => ({ key: x.code, label: `Iš „${x.name}“`, ico: "copy" }))
    });
    if (!from) return;
    const src = grCfg(cur, from);
    if (!Object.keys(src.tools || {}).length && !Object.keys(src.ids || {}).length) return toast("Ta rinka dar nenustatyta", { icon: "info" });
    cur = await grSave(m, x => {
      x.tools = structuredClone(src.tools || {});
      x.ids = structuredClone(src.ids || {});
    });
    repaint();
    toast(`Nukopijuota į „${mk.name}“`, { icon: "check" });
    if (m === grHere()) rebuildSite();
  });
}
// Jungiklis: išsaugoma iškart; nepavyko - grąžinama atgal. Surinkimo įrankiai (matavimas, srautas) - svetainė atnaujinama
async function grToggle(sw, m, mk, done) {
  const tool = GR_BY_ID.get(sw.dataset.grToggle);
  const on = sw.checked;
  sw.disabled = true;
  try {
    const S = await grSave(m, x => {
      x.tools[tool.id] = { ...(x.tools[tool.id] || {}), on };
    });
    toast(`${tool.name}: ${on ? "įjungta" : "išjungta"} · ${mk.name}`, { icon: "check" });
    if (tool.build && m === grHere()) rebuildSite();
    await done?.(S);
  } catch (err) {
    sw.checked = !on;
    toast(errText(err), { icon: "info", ms: 4200 });
  } finally {
    if (sw.isConnected) sw.disabled = false;
  }
}

async function renderGrowthTool(main, tool, m, markets, seq) {
  const mk = markets.find(x => x.code === m);
  const back = { href: grHref("", m), label: "Įrankiai" };
  main.innerHTML = pageHTML({ title: tool.name, back, body: loading(5), cls: "axNarrow grPage" });
  const [S, st, promos] = await Promise.all([loadSettings(), grStatus(true), loadPromos().catch(() => [])]);
  if (stale(seq)) return;
  let cur = S;
  const ctx = () => ({ S: cur, m, mk, st, promos, t: grTool(cur, m, tool.id) });
  const fields = tool.fields?.(ctx()) || [];
  const fieldRow = f => {
    const v = grGet(cur, m, tool, f);
    const name = `gr_${f.k}`;
    if (f.kind === "switch") return sswitch(name, esc(f.label), v === true);
    if (f.kind === "select") return fieldHTML(esc(f.label), `<select name="${esc(name)}">${f.opts.map(([o, l]) => `<option value="${esc(o)}"${sel(String(v || f.opts[0][0]) === o)}>${esc(l)}</option>`).join("")}</select>`);
    return sfld(esc(name), esc(f.label), v, { type: f.type || "text", ph: f.ph, mode: f.mode, max: f.max });
  };
  const checksHTML = () => {
    const list = tool.check?.(ctx()) || [];
    if (!list.length) return "";
    return groupHTML(
      list
        .map(c => {
          const mark = c.ok === true ? `<span class="grChk ok">${glyph("check")}</span>` : c.ok === false ? `<span class="grChk warn">!</span>` : `<span class="grChk">${glyph("info")}</span>`;
          const inner = `${mark}<span class="axRowTxt"><b class="grChkTxt">${esc(c.text)}</b></span>`;
          return c.href ? `<a class="axRow grCheckRow" href="${esc(c.href)}" data-nav>${inner}<span class="axChev">${glyph("chev-right")}</span></a>` : `<div class="axRow grCheckRow">${inner}</div>`;
        })
        .join(""),
      { head: "Ką reikia padaryti" }
    );
  };
  const linksHTML = () =>
    tool.links
      ? groupHTML(
          tool
            .links(ctx())
            .map(([u, l]) => `<div class="axRow grLink"><span class="axRowTxt"><b>${esc(l)}</b><small class="grUrl">${esc(u)}</small></span><button class="axBarBtn" type="button" data-gr-copyurl="${esc(u)}" aria-label="Kopijuoti nuorodą" title="Kopijuoti">${glyph("copy")}</button></div>`)
            .join(""),
          { head: "Nuorodos" }
        )
      : "";
  const previewHTML = () => {
    if (!tool.preview) return "";
    const t = grTool(cur, m, tool.id);
    const def = VD.gUspDefaults?.() || [];
    const items = [0, 1, 2].map(i => String(t.lt?.[i] || "").trim() || def[i] || "").filter(Boolean);
    return `<h2 class="igHead">Peržiūra</h2><div class="ig grPrev"><ul class="grUspPrev">${items.map((x, i) => `<li>${glyph(["drop", "truck", "gift"][i])}<span>${esc(x)}</span></li>`).join("")}</ul></div>`;
  };
  const paint = () => {
    const t = grTool(cur, m, tool.id);
    main.innerHTML = pageHTML({
      title: tool.name,
      back,
      actions: fields.length ? saveBtn({ form: "grForm" }) : "",
      head: `${grMarketSeg(markets, m, tool.id)}${grMarketLine(mk)}`,
      cls: "axNarrow grPage",
      body: `<div class="ig"><label class="axField axSwitchRow grMain">${icoHTML(tool.ico, tool.tone)}<span>${esc(t.on ? "Įjungta" : "Išjungta")} · ${esc(mk.name)}</span><input type="checkbox" class="admSwitchInp" data-gr-toggle="${tool.id}"${attr(t.on === true, "checked")} /></label></div>
<p class="igFoot">${esc(tool.sub)}${tool.server ? " · veikia serveryje" : ""}${tool.build ? " · statiniai puslapiai atnaujinami automatiškai" : ""}</p>
${checksHTML()}${linksHTML()}${
        fields.length
          ? `<form class="admForm admSettings" id="grForm" novalidate><p class="formErr axErr" role="alert" hidden></p>${groupHTML(fields.map(fieldRow).join(""), { head: "Nustatymai", foot: tool.foot ? esc(tool.foot) : "" })}</form>`
          : tool.foot
            ? `<p class="igFoot">${esc(tool.foot)}</p>`
            : ""
      }${previewHTML()}<div class="grExplain"><section><h3>${glyph("info")}Kaip veikia</h3><p>${esc(tool.how)}</p></section><section><h3>${glyph("chart")}Kodėl tai didina pardavimus</h3><p>${esc(tool.why)}</p></section></div>`
    });
    hydrateIcons(main);
  };
  paint();
  main.addEventListener("change", e => {
    const sw = e.target instanceof Element && e.target.closest("[data-gr-toggle]");
    if (sw)
      return grToggle(sw, m, mk, next => {
        cur = next;
        if (stale(seq)) return;
        const keep = A.dirty ? new FormData($("#grForm", main) || undefined) : null;
        paint();
        if (keep) for (const [k, v] of keep) if ($("#grForm", main)?.elements[k]) $("#grForm", main).elements[k].value = v;
        A.dirty = !!keep;
      });
    if (e.target.closest?.("#grForm")) A.dirty = true;
  });
  main.addEventListener("input", e => {
    if (e.target.closest?.("#grForm")) A.dirty = true;
  });
  main.addEventListener("click", e => {
    const b = e.target instanceof Element && e.target.closest("[data-gr-copyurl]");
    if (!b) return;
    navigator.clipboard?.writeText(b.dataset.grCopyurl).then(() => toast("Nuoroda nukopijuota", { icon: "check" }));
  });
  main.addEventListener("submit", e => {
    if (e.target.id !== "grForm") return;
    e.preventDefault();
    const form = e.target;
    busy($('.axSave[form="grForm"]', main), async () => {
      const errors = [];
      const vals = fields.map(f => {
        const el = form.elements[`gr_${f.k}`];
        let v = f.kind === "switch" ? el.checked : String(el.value || "").trim();
        if (f.kind !== "switch" && f.kind !== "select" && v) {
          if (f.re && !f.re.test(v)) errors.push(f.err || `${f.label} - netinkama reikšmė`);
          if (f.type === "url" && !/^https:\/\/\S+\.\S+$/.test(v)) errors.push(`${f.label} - nuoroda turi prasidėti https://`);
          if (f.num) {
            const n = num(v);
            if (!(Number.isFinite(n) && n >= (f.k.startsWith("days.") ? 0 : f.num[0]) && n <= f.num[1])) errors.push(`${f.label.replace(/, d\.$/, "")} - nuo ${f.k.startsWith("days.") ? 0 : f.num[0]} iki ${f.num[1]} d.`);
            v = Math.round(n);
          }
        }
        if (f.k.startsWith("ids.") && typeof v === "string") v = /^G-|^AW-/i.test(v) ? v.toUpperCase() : v;
        return [f, v];
      });
      showFormErr(form, errors);
      if (errors.length) return;
      cur = await grSave(m, x => {
        const t = (x.tools[tool.id] ||= {});
        for (const [f, v] of vals) {
          if (tool.set) tool.set(t, f.k, v);
          else if (f.k.startsWith("ids.")) x.ids[f.k.slice(4)] = v;
          else if (f.k.startsWith("days.")) {
            t.days ||= {};
            if (v === "" || v == null) delete t.days[f.k.slice(5)];
            else t.days[f.k.slice(5)] = v;
          } else t[f.k] = v;
        }
        // Sveikinimo nuolaida: parduotuvėje rodomas dydis - iš pasirinktos nuolaidos (pats kodas lieka paslėptas)
        if (tool.id === "welcome") {
          const pr = promos.find(r => r.id === t.promo);
          const p = pr ? promoNorm(pr) : null;
          t.pct = p?.kind === "percent" ? Number(pr.rule?.pct) || 0 : 0;
          t.eur = p?.kind === "amount" ? Number(pr.rule?.amount) || 0 : 0;
        }
      });
      A.dirty = false;
      paint();
      toast(`${tool.name}: išsaugota · ${mk.name}`, { icon: "check" });
      if (tool.build && m === grHere()) rebuildSite();
    });
  });
}
