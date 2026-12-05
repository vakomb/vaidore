// 43 - rinkos (v71): pasiūlymas pereiti į savo šalies parduotuvę, rinkų nuorodos poraštėje, peržiūros juosta.
// Rinka nustatoma tik pagal domeną (middleware.js) - čia niekur nenukreipiama automatiškai. Pirkėjo šalis - funkcinis
// slapukas vaidore_country (Vercel, iš IP; IP nesaugomas). Pasiūlymas rodomas, jei kita AKTYVI rinka skirta būtent tai šaliai,
// vieną kartą: „Likti čia“ / „✕“ - įsimenama (localStorage vaidore_mk_hint_v1, 90 d.). Robotams ir peržiūroje - nerodoma.
const MK_HINT_KEY = "vaidore_mk_hint_v1";
const MK_HINT_DAYS = 90;
const mkCookie = name => (document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`)) || [])[1] || "";
const mkList = () => (Array.isArray(MARKET.markets) ? MARKET.markets : []);
const mkPreviewOn = () => !!mkCookie("vaidore_mk_pv") || (() => {
  try {
    return sessionStorage.getItem("vd_mk_draft") === "1";
  } catch {
    return false;
  }
})();
const MK_SIGN = { EUR: "€", GBP: "£", PLN: "zł" };
// Rinka šaliai: tiksliausia (mažiausiai šalių) aktyvi rinka, kurioje ši šalis yra; tuščias šalių sąrašas - visos šalys
function mkForCountry(cc) {
  if (!/^[A-Z]{2}$/.test(cc || "")) return null;
  const fit = mkList().filter(m => m.active && (!m.countries?.length || m.countries.includes(cc)));
  return fit.sort((a, b) => (a.countries?.length || 999) - (b.countries?.length || 999))[0] || null;
}
// Tas pats puslapis kitoje rinkoje: dabartinė kalba, jei ji ten yra, kitaip - rinkos numatytoji
function mkUrlFor(m) {
  const lang = (m.locales || [m.locale]).includes(LANG) ? LANG : m.locale;
  const rel = L10N.pubRel ? L10N.pubRel(currentPath(), lang, m.locale) : currentPath();
  return `https://${m.domain}/${rel}`.replace(/\/$/, "");
}
function mkHintDismissed(code) {
  const v = store.get(MK_HINT_KEY, {});
  return v && v[code] && Date.now() - v[code] < MK_HINT_DAYS * 864e5;
}
function mkHintDismiss(code) {
  const v = store.get(MK_HINT_KEY, {}) || {};
  v[code] = Date.now();
  store.set(MK_HINT_KEY, v);
}
function mkHintHTML(m, cc) {
  const where = t(`mk.where.${cc}`);
  const title = where !== `mk.where.${cc}` ? t("mk.hintTitle", { where }) : t("mk.hintTitleAny");
  return `<div class="mkHint" id="mkHint" role="dialog" aria-modal="false" aria-labelledby="mkHintT">
  <button class="mkHintX" type="button" data-mk-stay aria-label="${esc(t("common.close"))}">${glyph("x")}</button>
  <p class="mkHintT" id="mkHintT">${esc(title)}</p>
  <p class="mkHintD">${esc(t("mk.hintText", { domain: m.domain, cur: t(`mk.cur.${m.currency || "EUR"}`) }))}</p>
  <div class="mkHintActs"><a class="btn mkHintGo" href="${esc(mkUrlFor(m))}" data-mk-go="${esc(m.code)}">${esc(t("mk.go", { domain: m.domain }))}</a><button class="mkHintStay" type="button" data-mk-stay>${esc(t("mk.stay"))}</button></div>
</div>`;
}
function mkHint() {
  if (!MARKET.code || mkPreviewOn() || /bot|crawl|spider|lighthouse|headless/i.test(navigator.userAgent)) return;
  const cc = mkCookie("vaidore_country");
  const m = mkForCountry(cc);
  if (!m || m.code === MARKET.code || !m.domain || mkHintDismissed(m.code)) return;
  // Dabartinė rinka jau skirta šiai šaliai (pvz. EU ir lietuvis, kai LT rinka neaktyvi) - nesiūlome
  if (MARKET.countries?.includes(cc) && !(m.countries?.length && m.countries.length < (MARKET.countries?.length || 999))) return;
  document.body.insertAdjacentHTML("beforeend", mkHintHTML(m, cc));
  const el = $("#mkHint");
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("on")));
  el.addEventListener("click", e => {
    const stay = e.target.closest("[data-mk-stay]");
    const go = e.target.closest("[data-mk-go]");
    if (go) {
      mkHintDismiss(m.code);
      return;
    }
    if (!stay) return;
    mkHintDismiss(m.code);
    el.classList.remove("on");
    setTimeout(() => el.remove(), 320);
  });
}
// Poraštė: kitų aktyvių rinkų nuorodos („Lietuva €“ · „United Kingdom £“) - tas pats puslapis kitame domene
function mkFooterHTML() {
  const list = mkList().filter(m => m.active && m.domain);
  if (!MARKET.code || list.length < 2) return "";
  return `<nav class="ftrMk" aria-label="${esc(t("mk.regionAria"))}"><span class="ftrMkL">${glyph("globe")}${esc(t("mk.region"))}</span>${list
    .map(
      m =>
        `<a href="${esc(mkUrlFor(m))}"${m.code === MARKET.code ? ' aria-current="true"' : ""} data-mk-link="${esc(m.code)}">${esc(m.name || m.domain)} <span>${esc(
          MK_SIGN[m.currency] || m.currency || ""
        )}</span></a>`
    )
    .join("")}</nav>`;
}
// Peržiūra (administravimas: Rinkos → „Peržiūrėti kaip …“): juosta viršuje su rinka, juodraščio žyme ir „Baigti“
function mkPreviewBar() {
  if (!MARKET.code || !mkPreviewOn()) return;
  const draft = (() => {
    try {
      return sessionStorage.getItem("vd_mk_draft") === "1";
    } catch {
      return false;
    }
  })();
  document.body.insertAdjacentHTML(
    "beforeend",
    `<div class="mkPv" id="mkPv" role="status"><span class="mkPvDot" aria-hidden="true"></span><b>${esc(t("mk.preview"))}</b><span>${esc(MARKET.domain || MARKET.code)}</span>${
      draft ? `<span class="mkPvTag">${esc(t("mk.draft"))}</span>` : ""
    }<a href="./?market=off&amp;preview=0" data-mk-end>${esc(t("mk.endPreview"))}</a></div>`
  );
  $("#mkPv [data-mk-end]").addEventListener("click", () => {
    try {
      sessionStorage.removeItem("vd_mk_draft");
    } catch {
      /* nieko */
    }
  });
}
function bindMarket() {
  mkPreviewBar();
  // Pasiūlymas - kai puslapis nurimo (ne kritiniame kelyje, nekeičia išdėstymo - fiksuota kortelė)
  const go = () => setTimeout(mkHint, 1200);
  if ("requestIdleCallback" in window) requestIdleCallback(go, { timeout: 3000 });
  else go();
}
