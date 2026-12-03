// 39 - atsiliepimai (v57, Vaido sprendimas): rašyti gali VISI ir visada - prekės puslapyje, puslapyje „Atsiliepimai“,
// paskyroje prie užsakymo. Siunčiama per serverį (shop/review: apsauga nuo šlamšto), skelbiama tik po peržiūros
// administravime. „Patvirtintas pirkėjas“ - kai serveris randa apmokėtą užsakymą su ta preke arba pažymi administratorius.
// Prekės puslapyje: suvestinė (vidurkis, pasiskirstymas 5-1), „Rašyti atsiliepimą“, sąrašas (naujausi, po 6), tuščia būsena.
const REV_PAGE = 6;
const REV_SENT_KEY = "vd_rev_sent"; // sessionStorage: šiame apsilankyme jau parašyta (prekės id)
const revSent = (() => {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(REV_SENT_KEY) || "[]"));
  } catch {
    return new Set();
  }
})();
function markRevSent(id) {
  revSent.add(id);
  try {
    sessionStorage.setItem(REV_SENT_KEY, JSON.stringify([...revSent]));
  } catch {}
}
// Rodomas vardas - privatumui vardas ir pavardės pirmoji raidė („Julius Pauliukonis“ → „Julius P.“)
function shortName(n) {
  const w = String(n || "").trim().split(/\s+/).filter(Boolean);
  if (w.length < 2) return w[0] || "";
  const last = w[w.length - 1];
  return /^[\p{L}]\.?$/u.test(last) ? `${w[0]} ${last.replace(/\.?$/, ".")}` : `${w[0]} ${last[0].toUpperCase()}.`;
}
function revStats(list) {
  const rated = list.filter(r => r?.rating >= 1 && r.rating <= 5);
  const dist = [5, 4, 3, 2, 1].map(s => rated.filter(r => Math.round(r.rating) === s).length);
  const avg = rated.length ? rated.reduce((s, r) => s + r.rating, 0) / rated.length : 0;
  return { n: rated.length, avg, dist, total: list.length };
}
const avgTxt = v => v.toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const revDate = r => (r.date ? fmtDate(r.date) : "");
const verifiedHTML = () => `<span class="revVer">${glyph("check")}${t("reviews.verified")}</span>`;
// Viena eilutė (prekės puslapyje ir „Atsiliepimai“): avataras, vardas, data, „Patvirtintas pirkėjas“, žvaigždutės, tekstas
function revItemHTML(r, { product = null, hidden = false } = {}) {
  const nm = shortName(r.name);
  return `<article class="revItem"${hidden ? " hidden" : ""}>
<header class="revItemHead"><span class="revAva" aria-hidden="true">${esc((nm[0] || "?").toUpperCase())}</span><span class="revWho"><span class="revName"><b>${esc(nm)}</b>${r.verified ? verifiedHTML() : ""}</span><span class="revMeta">${
    r.rating ? starsHTML(r.rating) : ""
  }${r.date ? `<time datetime="${esc(r.date)}">${esc(revDate(r))}</time>` : ""}</span></span></header>
<p class="revText">${esc(r.text)}</p>${(r.lang || "lt") !== LANG ? `<p class="revLang">${t(`reviews.lang.${r.lang === "en" ? "en" : "lt"}`)}</p>` : ""}
${product ? `<a class="revProd" href="${productUrl(product)}" data-nav><span class="art revProdArt${product.images?.length ? " hasPhoto" : ""}" style="--tint:${product.look.tint}">${artImg(product, { sizes: "48px" })}</span><span>${esc(product.name)}</span></a>` : ""}
</article>`;
}
// Suvestinė: didelis vidurkis + žvaigždutės + kiek, pasiskirstymo juostos, raginimas rašyti
function revSummaryHTML(stats, { pid = "", lead = "" } = {}) {
  const sent = pid && revSent.has(pid);
  const cta = sent
    ? `<p class="revSent">${glyph("check")}${t("rev.sentNote")}</p>`
    : `<div class="revCta">${lead && stats.n ? `<p>${esc(lead)}</p>` : ""}<button class="btn primary" type="button" data-write-review="${esc(pid)}">${glyph("edit")}${t("rev.write")}</button></div>`;
  if (!stats.n)
    return `<div class="revTop revNone"><div class="revEmptyStars" aria-hidden="true">${"★".repeat(5)}</div><h3>${t("rev.noneTitle")}</h3><p>${t(pid ? "rev.noneText" : "rev.noneTextAll")}</p>${cta}</div>`;
  const max = Math.max(...stats.dist, 1);
  return `<div class="revTop">
<div class="revScore"><b class="revAvg">${avgTxt(stats.avg)}</b><span class="revScoreR">${starsHTML(stats.avg)}<small>${tn("rev.basedOn", stats.n)}</small></span></div>
<ul class="revDist" aria-label="${esc(t("rev.distLabel"))}">${stats.dist
    .map((c, i) => `<li><span class="revDistS">${5 - i}<i aria-hidden="true">★</i></span><span class="revBar" aria-hidden="true"><i style="--w:${((c / max) * 100).toFixed(1)}%"></i></span><span class="revDistN">${c}</span></li>`)
    .join("")}</ul>
${cta}
</div>`;
}
// Prekės puslapis: viso bloko HTML (antraštė - kaip kitų skyrių)
function pdReviewsHTML(p) {
  const list = reviewsOf([p]).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  const st = revStats(list);
  const items = list.map((r, i) => revItemHTML(r, { hidden: i >= REV_PAGE })).join("");
  const more = list.length > REV_PAGE ? `<button class="btn ghost revMore" type="button" data-rev-more>${t("rev.more", { n: list.length - REV_PAGE })}</button>` : "";
  return `${bandHTML(t("pd.reviewsTitle"), st.n ? t("rev.bandLine") : "", st.n ? "atsiliepimai" : "")}<div class="wrap revWrap">${revSummaryHTML(st, { pid: p.id, lead: t("rev.lead") })}${
    list.length ? `<div class="revList">${items}</div>${more}` : ""
  }</div>`;
}

// ── Forma ──────────────────────────────────────────────
const RATE_WORDS = () => [t("rev.r1"), t("rev.r2"), t("rev.r3"), t("rev.r4"), t("rev.r5")];
function revProductOptions() {
  return TYPES.filter(tp => PRODUCTS.some(p => typeOf(p) === tp.id))
    .map(
      tp =>
        `<optgroup label="${esc(tp.name)}">${PRODUCTS.filter(p => typeOf(p) === tp.id)
          .sort((a, b) => a.name.localeCompare(b.name, LOCALE))
          .map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`)
          .join("")}</optgroup>`
    )
    .join("");
}
function openReviewForm(productId = "") {
  let p = productId ? BY_ID.get(productId) : null;
  let rating = 0;
  const opened = Date.now();
  const myName = shortName(auth.profile?.name || "");
  const logged = !!auth.user;
  const head = pp =>
    pp
      ? `<div class="revFormProd"><span class="art revProdArt${pp.images?.length ? " hasPhoto" : ""}" style="--tint:${pp.look.tint}">${artImg(pp, { sizes: "56px" })}</span><span><b>${esc(pp.name)}</b><small>${esc(kindName(pp))}</small></span></div>`
      : "";
  openSheet({
    title: t("review.title"),
    html: `<form class="sheetPad reviewForm" novalidate>
<div data-rev-prod>${
      p
        ? head(p)
        : `<label class="field"><span>${t("rev.product")}</span><select name="product" required><option value="">${t("rev.productPh")}</option>${revProductOptions()}</select></label>`
    }</div>
<fieldset class="rateBox"><legend>${t("review.rating")}</legend><div class="rateRow" role="radiogroup" aria-label="${t("review.rating")}">${[1, 2, 3, 4, 5]
      .map(n => `<button type="button" role="radio" data-rate="${n}" aria-checked="false" aria-label="${t("reviews.stars", { r: n })}">★</button>`)
      .join("")}</div><p class="rateWord" aria-live="polite">${t("rev.tapStars")}</p></fieldset>
<label class="field"><span>${t("rev.text")}</span><textarea name="text" rows="5" minlength="10" maxlength="1200" required placeholder="${t("review.ph")}"></textarea><small class="revCount"><span data-rev-count>0</span> / 1200</small></label>
<label class="field"><span>${t("review.name")}</span><input name="name" maxlength="60" autocomplete="given-name" required value="${esc(myName)}" /></label>
${
  logged
    ? ""
    : `<label class="field"><span>${t("rev.email")}</span><input name="email" type="email" inputmode="email" autocomplete="email" maxlength="254" placeholder="${t("rev.emailPh")}" /><small>${t("rev.emailHint")}</small></label>`
}
<label class="revHp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off" /></label>
<p class="formErr" role="alert" hidden></p>
<button class="btn primary block" type="submit">${t("rev.send")}</button>
<p class="revRules">${t("rev.rules")}</p>
</form>`
  });
  const form = $("#sheetBody form");
  const err = $(".formErr", form);
  const word = $(".rateWord", form);
  const paint = (hover = 0) => {
    const v = hover || rating;
    $$("[data-rate]", form).forEach(b => {
      b.classList.toggle("on", Number(b.dataset.rate) <= v);
      b.setAttribute("aria-checked", String(Number(b.dataset.rate) === rating));
    });
    word.textContent = v ? RATE_WORDS()[v - 1] : t("rev.tapStars");
    word.classList.toggle("set", !!v);
  };
  const showErr = msg => {
    err.textContent = msg;
    err.hidden = false;
    err.scrollIntoView({ block: "nearest", behavior: reduceMotion() ? "auto" : "smooth" });
  };
  form.addEventListener("click", e => {
    const b = e.target instanceof Element && e.target.closest("[data-rate]");
    if (!b) return;
    rating = Number(b.dataset.rate);
    paint();
    err.hidden = true;
    b.classList.add("pop");
    setTimeout(() => b.classList.remove("pop"), 320);
  });
  form.addEventListener("pointerover", e => {
    const b = e.pointerType === "mouse" && e.target instanceof Element && e.target.closest("[data-rate]");
    if (b) paint(Number(b.dataset.rate));
  });
  $(".rateRow", form).addEventListener("pointerleave", () => paint());
  $(".rateRow", form).addEventListener("keydown", e => {
    if (!["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    rating = Math.max(1, Math.min(5, (rating || 0) + (e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : -1)));
    paint();
    $(`[data-rate="${rating}"]`, form).focus();
  });
  const ta = $("textarea", form);
  ta.addEventListener("input", () => ($("[data-rev-count]", form).textContent = String(ta.value.length)));
  $("select[name=product]", form)?.addEventListener("change", e => (p = BY_ID.get(e.target.value) || null));
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    if (!p) return showErr(t("rev.needProduct"));
    if (!rating) return showErr(t("rev.needRating"));
    if (String(f.text || "").trim().length < 10) return showErr(t("review.short"));
    if (!String(f.name || "").trim()) return showErr(t("rev.needName"));
    const email = String(f.email || "").trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return showErr(t("rev.badEmail"));
    const btn = $("button[type=submit]", form);
    btn.disabled = true;
    btn.classList.add("loading");
    err.hidden = true;
    try {
      const res = await sbFn("shop/review", {
        method: "POST",
        body: JSON.stringify({ product_id: p.id, rating, name: f.name.trim(), text: f.text.trim(), email, hp: f.website || "", ms: Date.now() - opened, lang: LANG })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { user: data.error });
      markRevSent(p.id);
      track("Parašė atsiliepimą", { kvapas: p.name, ivertinimas: rating });
      $("#sheetBody").querySelector(".reviewForm").outerHTML = `<div class="sheetPad revDone"><span class="revDoneIco">${glyph("check")}</span><h3>${t("rev.thanksTitle")}</h3><p>${t(
        "rev.thanksText"
      )}</p>${data.verified ? `<p class="revDoneVer">${verifiedHTML()}</p>` : ""}<button class="btn primary block" type="button" data-sheet-close>${t("common.close")}</button></div>`;
      hydrateIcons($("#sheetBody"));
      // Prekės puslapyje - vietoj mygtuko „Ačiū, atsiliepimas bus paskelbtas…“
      const sec = $("#pdReviews");
      if (sec && pdState.id === p.id) sec.innerHTML = pdReviewsHTML(p);
    } catch (ex) {
      logError("review", ex);
      btn.disabled = false;
      btn.classList.remove("loading");
      showErr(ex.user || (navigator.onLine === false ? t("errors.offline") : t("rev.failed")));
    }
  });
  paint();
}
document.addEventListener("click", e => {
  const tx = e.target instanceof Element ? e.target : null;
  const w = tx?.closest("[data-write-review]");
  if (w) {
    e.preventDefault();
    return openReviewForm(w.dataset.writeReview || "");
  }
  const more = tx?.closest("[data-rev-more]");
  if (more) {
    const list = more.previousElementSibling;
    const hid = list ? [...list.querySelectorAll(".revItem[hidden]")] : [];
    hid.slice(0, REV_PAGE * 2).forEach(el => (el.hidden = false));
    const left = list ? list.querySelectorAll(".revItem[hidden]").length : 0;
    if (left) more.textContent = t("rev.more", { n: left });
    else more.remove();
  }
});
