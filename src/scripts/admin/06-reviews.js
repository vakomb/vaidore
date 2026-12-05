// 06 - Atsiliepimai (v57): rašyti gali visi (serveris shop/review), parduotuvėje rodomi tik paskelbti.
// Kortelėje: prekė (Keisti prekę - paieška; jei rastas užsakymas - jo prekės pirmos), įvertinimas, tekstas, vardas, data,
// el. paštas (tik administratoriui, review_private), susietas užsakymas, jungiklis „Patvirtintas pirkėjas“,
// Paskelbti / Paslėpti / Ištrinti. Pakeitus paskelbtą - katalogas atnaujinamas iškart. v58: nuotraukos (iki 5) - peržiūra,
// pašalinimas (serveris trina ir iš Storage); ištrinant atsiliepimą su nuotraukomis - per serverį (shop/admin review-delete).
const REV_FILTERS = [
  ["pending", "Laukia"],
  ["approved", "Paskelbti"],
  ["hidden", "Paslėpti"]
];
const revState = { filter: "pending", rows: [], mail: new Map(), orders: new Map(), q: "" };
const revProd = id => VD.CAT.products.find(p => p.id === id) || null;
const revStars = n => `<span class="admStars" aria-label="${n || 0} iš 5">${"★".repeat(n || 0)}<span>${"★".repeat(5 - (n || 0))}</span></span>`;

async function renderReviews(main, _param, seq) {
  const back = hubBack();
  main.innerHTML = pageHTML({ title: "Atsiliepimai", back, body: loading(4) });
  const [rows, priv] = await Promise.all([sbRest("reviews?select=*&order=created_at.desc&limit=1000"), sbRest("review_private?select=review_id,email").catch(() => [])]);
  revState.rows = rows || [];
  revState.mail = new Map((priv || []).filter(x => x.email).map(x => [x.review_id, x.email]));
  const oids = [...new Set(revState.rows.map(r => r.order_id).filter(Boolean))];
  const orders = oids.length ? await sbRest(`orders?select=id,ref,email,product_ids,created_at&id=in.(${oids.join(",")})`).catch(() => []) : [];
  revState.orders = new Map((orders || []).map(o => [o.id, o]));
  if (stale(seq)) return;
  main.innerHTML = pageHTML({
    title: "Atsiliepimai",
    back,
    tools: segHTML(REV_FILTERS.map(([id, name]) => [id, name, revState.rows.filter(r => r.status === id).length]), revState.filter, "data-rf"),
    body: `${searchHTML("revQ", "Ieškoti: vardas, tekstas, prekė, el. paštas", revState.q)}<div id="revList"></div><p class="igFoot">Rašyti gali visi - prekės puslapyje, puslapyje „Atsiliepimai“ ir paskyroje. Parduotuvėje rodomi tik paskelbti. „Patvirtintas pirkėjas“ pažymimas automatiškai, kai randamas apmokėtas užsakymas su ta preke - galite pakeisti.</p>`,
    cls: "axNarrow"
  });
  hydrateIcons(main);
  paintReviews();
  main.addEventListener("click", reviewsClick);
  main.addEventListener("change", reviewsChange);
  $("#revQ", main)?.addEventListener("input", e => {
    revState.q = e.target.value;
    paintReviews();
  });
}
function revRows() {
  const q = fold(revState.q.trim());
  return revState.rows.filter(r => {
    if (r.status !== revState.filter) return false;
    if (!q) return true;
    const p = revProd(r.product_id);
    return fold(`${r.name} ${r.text} ${p?.name || r.product_id} ${revState.mail.get(r.id) || ""}`).includes(q);
  });
}
function revCardHTML(r) {
  const p = revProd(r.product_id);
  const mail = revState.mail.get(r.id);
  const o = r.order_id ? revState.orders.get(r.order_id) : null;
  const lang = r.lang && r.lang !== "lt" ? ` · ${esc(String(r.lang).toUpperCase())}` : "";
  return `<article class="ig admReview" data-rid="${esc(r.id)}">
<div class="admRevProd">${p ? thumb(p) : `<span class="admThumb"></span>`}<span class="admRevProdTxt"><b>${p ? `<a href="admin/kvapai/${esc(p.id)}" data-nav>${esc(p.name)}</a>` : `${esc(r.product_id)} <em>(prekė nerasta)</em>`}</b><small>${
    p ? esc(VD.TYPES.find(x => x.id === (p.type || "kvepalai"))?.one || "") : ""
  }</small></span><button class="btn ghost small" type="button" data-ra="product">${glyph("edit")}Keisti prekę</button></div>
<header>${revStars(r.rating)}<span class="admMuted">${fmtDateTime(r.created_at)}${lang}</span></header>
<p class="admRevText">${esc(r.text)}</p>${
    r.photos?.length
      ? `<div class="admRevPics">${r.photos
          .map(
            (u, i) =>
              `<span class="admRevPic"><a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Nuotrauka ${i + 1}" loading="lazy" /></a><button type="button" data-rv-photo="${esc(u)}" aria-label="Pašalinti nuotrauką ${i + 1}">${glyph("x")}</button></span>`
          )
          .join("")}</div>`
      : ""
  }
<p class="admRevWho"><b>${esc(r.name)}</b>${mail ? ` · <a href="mailto:${esc(mail)}">${esc(mail)}</a>` : r.user_id ? " · prisijungęs pirkėjas" : " · svečias"}</p>
<label class="axSwitchRow admRevVer"><span>Patvirtintas pirkėjas<small>${
    o ? `Rastas užsakymas <a href="admin/uzsakymai/${esc(orderKey(o))}" data-nav>${esc(o.ref || "")}</a>` : r.verified ? "Pažymėta rankiniu būdu" : "Užsakymas nerastas - pažymėkite, jei žinote, kad pirko"
  }</small></span><input type="checkbox" class="admSwitchInp" data-rv-ver${attr(r.verified, "checked")} /></label>
<div class="axActRow">${r.status !== "approved" ? `<button class="btn primary small" type="button" data-ra="approved">${glyph("check")}Paskelbti</button>` : ""}${
    r.status !== "hidden" ? `<button class="btn ghost small" type="button" data-ra="hidden">${glyph("eye-off")}Paslėpti</button>` : ""
  }<button class="btn danger small" type="button" data-ra="delete">${glyph("trash")}Ištrinti</button></div>
</article>`;
}
function paintReviews() {
  const box = $("#revList");
  if (!box) return;
  $$("[data-rf]").forEach(b => {
    b.setAttribute("aria-selected", String(b.dataset.rf === revState.filter));
    $("small", b).textContent = String(revState.rows.filter(r => r.status === b.dataset.rf).length);
  });
  const rows = revRows();
  if (!rows.length) {
    box.innerHTML = revState.q.trim()
      ? emptyBox("Nieko nerasta", "Pabandykite kitą paieškos žodį.")
      : emptyBox(revState.filter === "pending" ? "Naujų atsiliepimų nėra" : "Nėra", revState.filter === "pending" ? "Kai kas nors parašys atsiliepimą, jis atsiras čia - gausite ir laišką." : "");
    return;
  }
  box.innerHTML = `<div class="admReviews">${rows.map(revCardHTML).join("")}</div>`;
  hydrateIcons(box);
}
async function revSave(r, patch, msg) {
  await sbRest(`reviews?id=eq.${r.id}`, { method: "PATCH", body: patch });
  Object.assign(r, patch);
  // Parduotuvėje matomi tik paskelbti - katalogą atnaujiname, jei paliestas paskelbtas
  if (r.status === "approved" || patch.status) await catalogChanged(msg);
  else toast(msg, { icon: "check" });
}
async function reviewsChange(e) {
  const inp = e.target instanceof Element && e.target.closest("[data-rv-ver]");
  if (!inp) return;
  const r = revState.rows.find(x => x.id === inp.closest("[data-rid]").dataset.rid);
  if (!r) return;
  inp.disabled = true;
  try {
    await revSave(r, { verified: inp.checked }, inp.checked ? "Pažymėta: patvirtintas pirkėjas" : "Patvirtinimas nuimtas");
    paintReviews();
  } catch (err) {
    inp.checked = !inp.checked;
    toast(err.message, { icon: "info" });
  } finally {
    inp.disabled = false;
  }
}
// Prekės pasirinkimas: paieška; užsakymo prekės - pirmos
function pickReviewProduct(r) {
  return new Promise(resolve => {
    let pick = null;
    const o = r.order_id ? revState.orders.get(r.order_id) : null;
    const fromOrder = new Set(o?.product_ids || []);
    const all = [...VD.CAT.products].sort((a, b) => (fromOrder.has(b.id) - fromOrder.has(a.id)) || a.name.localeCompare(b.name, "lt"));
    const row = p =>
      `<button type="button" class="axRow admPickRow" data-pick="${esc(p.id)}" data-ix="${esc(fold(`${p.name} ${p.id} ${p.inspired || ""}`))}" aria-current="${p.id === r.product_id ? "true" : "false"}">${thumb(p)}<span class="axRowTxt"><b>${esc(p.name)}</b><small>${esc(
        [VD.TYPES.find(x => x.id === (p.type || "kvepalai"))?.one, fromOrder.has(p.id) ? "iš užsakymo" : "", p.visible === false ? "paslėpta" : ""].filter(Boolean).join(" · ")
      )}</small></span>${p.id === r.product_id ? glyph("check") : ""}</button>`;
    openSheet({
      title: "Kuri prekė?",
      tall: true,
      html: `<div class="sheetPad admPick"><div class="sheetSearch">${searchHTML("rvPickQ", "Ieškoti prekės")}</div><div class="ig admPickList">${all.map(row).join("")}</div><p class="igFoot" data-none hidden>Nieko nerasta</p></div>`,
      onClose: () => resolve(pick)
    });
    const body = $("#sheetBody");
    hydrateIcons(body);
    const q = $("#rvPickQ", body);
    q.addEventListener("input", () => {
      const w = fold(q.value.trim());
      let n = 0;
      $$("[data-pick]", body).forEach(b => {
        b.hidden = !!w && !b.dataset.ix.includes(w);
        if (!b.hidden) n++;
      });
      $("[data-none]", body).hidden = !!n;
      body.scrollTop = 0;
    });
    body.addEventListener("click", e => {
      const b = e.target instanceof Element && e.target.closest("[data-pick]");
      if (!b) return;
      pick = b.dataset.pick;
      closeSheet();
    });
  });
}
async function reviewsClick(e) {
  const t = e.target instanceof Element ? e.target : null;
  const f = t?.closest("[data-rf]");
  if (f) {
    revState.filter = f.dataset.rf;
    return paintReviews();
  }
  const ph = t?.closest("[data-rv-photo]");
  if (ph) {
    const r = revState.rows.find(x => x.id === ph.closest("[data-rid]").dataset.rid);
    if (!r || !(await askConfirm("Nuotrauka bus pašalinta iš atsiliepimo ir ištrinta.", { title: "Pašalinti nuotrauką?", ok: "Pašalinti", danger: true }))) return;
    return busy(ph, async () => {
      const d = await shopAdmin({ action: "review-photo-delete", review_id: r.id, url: ph.dataset.rvPhoto });
      r.photos = d.photos || [];
      paintReviews();
      if (r.status === "approved") await catalogChanged("Nuotrauka pašalinta");
      else toast("Nuotrauka pašalinta", { icon: "check" });
    });
  }
  const b = t?.closest("[data-ra]");
  if (!b) return;
  const r = revState.rows.find(x => x.id === b.closest("[data-rid]").dataset.rid);
  if (!r) return;
  const act = b.dataset.ra;
  if (act === "product") {
    const pid = await pickReviewProduct(r);
    if (!pid || pid === r.product_id) return;
    return busy(b, async () => {
      await revSave(r, { product_id: pid }, `Prekė pakeista: ${revProd(pid)?.name || pid}`);
      paintReviews();
    });
  }
  const wasPublic = r.status === "approved";
  if (act === "delete" && !(await askConfirm("Atsiliepimas bus ištrintas visam laikui.", { title: "Ištrinti atsiliepimą?", ok: "Ištrinti", danger: true }))) return;
  busy(b, async () => {
    if (act === "delete") {
      if (r.photos?.length) await shopAdmin({ action: "review-delete", review_id: r.id });
      else await sbRest(`reviews?id=eq.${r.id}`, { method: "DELETE" });
      revState.rows = revState.rows.filter(x => x !== r);
      if (wasPublic) await catalogChanged("Ištrinta");
      else toast("Ištrinta", { icon: "check" });
    } else {
      await sbRest(`reviews?id=eq.${r.id}`, { method: "PATCH", body: { status: act } });
      r.status = act;
      if (act === "approved" || wasPublic) await catalogChanged(act === "approved" ? "Atsiliepimas paskelbtas" : "Paslėpta");
    }
    paintReviews();
    loadCounts();
  });
}
