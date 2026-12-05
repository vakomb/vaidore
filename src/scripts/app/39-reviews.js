// 39 - atsiliepimai (v57, Vaido sprendimas): rašyti gali VISI ir visada - prekės puslapyje, puslapyje „Atsiliepimai“,
// paskyroje prie užsakymo. Siunčiama per serverį (shop/review: apsauga nuo šlamšto), skelbiama tik po peržiūros
// administravime. „Patvirtintas pirkėjas“ - kai serveris randa apmokėtą užsakymą su ta preke arba pažymi administratorius.
// Prekės puslapyje: suvestinė (vidurkis, pasiskirstymas 5-1), „Rašyti atsiliepimą“, pirkėjų nuotraukos, sąrašas (naujausi,
// po 6), tuščia būsena. v58: iki 5 nuotraukų atsiliepime (sumažinamos naršyklėje, tikrina ir įkelia serveris), peržiūra per
// visą ekraną (#pvWrap, langas „photo“ - 09-sheet.js), kiekviename atsiliepime - prekė („Pirko“ / „Atsiliepimas apie“).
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
// Nuotraukos: data-pv-set - grupė, data-pv-src / data-pv-cap - kiekviena nuotrauka (peržiūrai per visą ekraną)
const revCap = r => [shortName(r.name), r.rating ? `${"★".repeat(r.rating)}` : "", r.p?.name || ""].filter(Boolean).join(" · ");
const revPicHTML = (src, cap, i, n) =>
  `<button class="revPic" type="button" data-pv-src="${esc(src)}" data-pv-cap="${esc(cap)}" aria-label="${esc(t("rev.photoOf", { i: i + 1, n }))}"><img ${imgAttrs(src, "120px")} alt="" loading="lazy" decoding="async" /></button>`;
// Prekė, apie kurią atsiliepimas: nuotrauka, „Pirko“ (patvirtintas) arba „Atsiliepimas apie“, pavadinimas, talpa
function revProdHTML(r) {
  const p = r.p;
  if (!p) return "";
  return `<a class="revProd" href="${productUrl(p)}" data-nav><span class="art revProdArt${p.images?.length ? " hasPhoto" : ""}" style="--tint:${p.look.tint}">${artImg(p, { sizes: "48px" })}</span><span class="revProdTxt"><small>${t(
    r.verified ? "rev.bought" : "rev.about"
  )}</small><b>${esc(p.name)}</b></span>${glyph("chev-right")}</a>`;
}
// Vienas atsiliepimas (prekės puslapyje ir „Atsiliepimai“): avataras, vardas, „Patvirtintas pirkėjas“, žvaigždutės, data,
// tekstas, nuotraukos, prekė
function revItemHTML(r, { hidden = false } = {}) {
  const nm = shortName(r.name);
  const pics = (r.photos || []).slice(0, 5);
  const cap = revCap(r);
  return `<article class="revItem"${hidden ? " hidden" : ""}>
<header class="revItemHead"><span class="revAva" aria-hidden="true">${esc((nm[0] || "?").toUpperCase())}</span><span class="revWho"><span class="revName"><b>${esc(nm)}</b>${r.verified ? verifiedHTML() : ""}</span><span class="revMeta">${
    r.rating ? starsHTML(r.rating) : ""
  }${r.date ? `<time datetime="${esc(r.date)}">${esc(revDate(r))}</time>` : ""}</span></span></header>
<p class="revText">${esc(r.text)}</p>${(r.lang || "lt") !== LANG ? `<p class="revLang">${t(`reviews.lang.${["en", "pl"].includes(r.lang) ? r.lang : "lt"}`)}</p>` : ""}
${pics.length ? `<div class="revPics" data-pv-set>${pics.map((u, i) => revPicHTML(u, cap, i, pics.length)).join("")}</div>` : ""}
${revProdHTML(r)}
</article>`;
}
// Pirkėjų nuotraukos - visos vienoje eilėje (naujausios pirmos), paspaudus - per visą ekraną
function revStripHTML(list) {
  const all = list.flatMap(r => (r.photos || []).slice(0, 5).map(u => [u, revCap(r)]));
  if (!all.length) return "";
  return `<div class="revStrip"><p class="revStripT">${t("rev.custPhotos")} <small>${all.length}</small></p><div class="revStripRow" data-pv-set>${all
    .map(([u, cap], i) => revPicHTML(u, cap, i, all.length))
    .join("")}</div></div>`;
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
  return `${bandHTML(t("pd.reviewsTitle"), st.n ? t("rev.bandLine") : "", st.n ? "atsiliepimai" : "")}<div class="wrap revWrap">${revSummaryHTML(st, { pid: p.id, lead: t("rev.lead") })}${revStripHTML(list)}${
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
// ── Nuotraukos formoje: sumažinamos naršyklėje (ilgoji kraštinė iki 1280 px, WebP, jei nepavyksta - JPEG) ──
const REV_MAX_PHOTOS = 5;
const REV_PHOTO_PX = 1280;
async function revPhotoData(file) {
  let bmp;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    const url = URL.createObjectURL(file);
    try {
      bmp = new Image();
      bmp.src = url;
      await bmp.decode();
    } catch {
      throw new Error(t("rev.photoBad"));
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const bw = bmp.naturalWidth || bmp.width;
  const bh = bmp.naturalHeight || bmp.height;
  const k = Math.min(1, REV_PHOTO_PX / Math.max(bw, bh));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bw * k));
  c.height = Math.max(1, Math.round(bh * k));
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; // permatomas fonas - baltas (JPEG)
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const blobOf = (type, q) => new Promise(res => c.toBlob(res, type, q));
  let blob = await blobOf("image/webp", 0.8);
  if (!blob || blob.type !== "image/webp") blob = await blobOf("image/jpeg", 0.84);
  if (!blob) throw new Error(t("rev.photoBad"));
  const data = await new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.onerror = () => rej(new Error(t("rev.photoBad")));
    fr.readAsDataURL(blob);
  });
  return { data, url: URL.createObjectURL(blob) };
}
const revPickHTML = photos =>
  `${photos
    .map(
      (ph, i) =>
        `<span class="revThumb${ph.busy ? " busy" : ""}">${ph.url ? `<img src="${esc(ph.url)}" alt="" />` : ""}${
          ph.busy ? "" : `<button type="button" class="revThumbX" data-rev-rm="${i}" aria-label="${esc(t("rev.photoRemove"))}">${glyph("x")}</button>`
        }</span>`
    )
    .join("")}${
    photos.length < REV_MAX_PHOTOS
      ? `<label class="revAdd">${glyph("camera")}<span>${photos.length ? t("rev.addMore") : t("rev.addPhoto")}</span><input type="file" accept="image/*" multiple hidden data-rev-file /></label>`
      : ""
  }`;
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
<div class="field revPhotoField"><span>${t("rev.photos")} <em>${t("rev.photosOpt")}</em></span><div class="revPick" data-rev-pick></div><small>${t("rev.photosHint")}</small></div>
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
  const photos = [];
  const pick = $("[data-rev-pick]", form);
  const paintPick = () => {
    pick.innerHTML = revPickHTML(photos);
    hydrateIcons(pick);
  };
  paintPick();
  pick.addEventListener("change", async e => {
    const inp = e.target instanceof HTMLInputElement && e.target.matches("[data-rev-file]") ? e.target : null;
    if (!inp) return;
    const files = [...inp.files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|hei[cf]|gif|avif)$/i.test(f.name));
    if (inp.files.length > REV_MAX_PHOTOS - photos.length) showErr(t("rev.photoMax"));
    const take = files.slice(0, REV_MAX_PHOTOS - photos.length);
    const slots = take.map(() => ({ busy: true }));
    photos.push(...slots);
    paintPick();
    for (const [k, f] of take.entries()) {
      try {
        Object.assign(slots[k], await revPhotoData(f), { busy: false });
      } catch (ex) {
        photos.splice(photos.indexOf(slots[k]), 1);
        showErr(ex.message);
      }
      paintPick();
    }
  });
  pick.addEventListener("click", e => {
    const x = e.target instanceof Element && e.target.closest("[data-rev-rm]");
    if (!x) return;
    const [ph] = photos.splice(Number(x.dataset.revRm), 1);
    if (ph?.url) URL.revokeObjectURL(ph.url);
    paintPick();
  });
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
    if (photos.some(ph => ph.busy)) return showErr(t("rev.photoWait"));
    const btn = $("button[type=submit]", form);
    btn.disabled = true;
    btn.classList.add("loading");
    err.hidden = true;
    try {
      const res = await sbFn("shop/review", {
        method: "POST",
        body: JSON.stringify({ product_id: p.id, rating, name: f.name.trim(), text: f.text.trim(), email, hp: f.website || "", ms: Date.now() - opened, lang: LANG, photos: photos.map(ph => ph.data) })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { user: data.error });
      markRevSent(p.id);
      track("Parašė atsiliepimą", { kvapas: p.name, ivertinimas: rating, nuotraukos: photos.length });
      photos.forEach(ph => ph.url && URL.revokeObjectURL(ph.url));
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
// ── Nuotraukų peržiūra per visą ekraną: braukimas (scroll-snap), rodyklės, klaviatūra ←/→, „2 / 5“, aprašas ──
const pv = { items: [], i: 0 };
function pvSync() {
  const track = $("#pv .pvTrack");
  if (!track) return;
  const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
  pv.i = Math.max(0, Math.min(pv.items.length - 1, i));
  $("#pv .pvCount").textContent = `${pv.i + 1} / ${pv.items.length}`;
  $("#pv .pvCap").textContent = pv.items[pv.i]?.cap || "";
  $("#pv .pvPrev").disabled = pv.i === 0;
  $("#pv .pvNext").disabled = pv.i === pv.items.length - 1;
}
function pvGo(i, smooth = true) {
  const track = $("#pv .pvTrack");
  if (!track) return;
  track.scrollTo({ left: i * track.clientWidth, behavior: smooth && !reduceMotion() ? "smooth" : "auto" });
}
function openPhotoViewer(items, start = 0) {
  if (!items.length) return;
  pv.items = items;
  pv.i = start;
  const one = items.length < 2;
  $("#pv").innerHTML = `<div class="pvTop"><span class="pvCount" aria-live="polite"></span><button class="pvClose" type="button" data-sheet-close aria-label="${esc(t("common.close"))}">${glyph("x")}</button></div>
<div class="pvTrack">${items.map((it, k) => `<figure class="pvSlide"><img ${imgAttrs(it.src, "100vw")} alt="${esc(t("rev.photoOf", { i: k + 1, n: items.length }))}" decoding="async" /></figure>`).join("")}</div>
${one ? "" : `<button class="pvNav pvPrev" type="button" aria-label="${esc(t("common.prev"))}">${glyph("chev-left")}</button><button class="pvNav pvNext" type="button" aria-label="${esc(t("common.next"))}">${glyph("chev-right")}</button>`}
<p class="pvCap"></p>`;
  $("#pvWrap").classList.toggle("one", one);
  hydrateIcons($("#pv"));
  showOverlay("photo");
  const track = $("#pv .pvTrack");
  requestAnimationFrame(() => {
    pvGo(start, false);
    pvSync();
  });
  track.addEventListener("scroll", () => requestAnimationFrame(pvSync), { passive: true });
}
document.addEventListener("keydown", e => {
  if (overlay.kind !== "photo") return;
  if (e.key === "ArrowRight") pvGo(pv.i + 1);
  if (e.key === "ArrowLeft") pvGo(pv.i - 1);
});
addEventListener("resize", () => overlay.kind === "photo" && pvGo(pv.i, false));
document.addEventListener("click", e => {
  const tx = e.target instanceof Element ? e.target : null;
  if (overlay.kind === "photo" && tx?.closest("#pv")) {
    if (tx.closest(".pvPrev")) return pvGo(pv.i - 1);
    if (tx.closest(".pvNext")) return pvGo(pv.i + 1);
    // paspaudus šalia nuotraukos - uždaroma
    if (tx.closest(".pvSlide") && !tx.closest("img")) return closeOverlay();
    return;
  }
  const pic = tx?.closest("[data-pv-src]");
  if (pic) {
    const set = pic.closest("[data-pv-set]");
    const all = set ? $$("[data-pv-src]", set) : [pic];
    return openPhotoViewer(
      all.map(b => ({ src: b.dataset.pvSrc, cap: b.dataset.pvCap || "" })),
      Math.max(0, all.indexOf(pic))
    );
  }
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
