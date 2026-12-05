// 19 - Paieška visame skydelyje (v61, kaip „Spotlight“): ⌘K / Ctrl+K, šoninio meniu „Ieškoti“, paieškos juosta
// Šiandien ir Daugiau ekranuose ([data-find]). Randa užsakymus (nr., vardas, el. paštas, telefonas, siuntos nr.), produktus,
// kvapus, nuolaidas (ir kodus), visus skyrius, vitrinos dalis, nustatymus ir greitus veiksmus. Duomenys - tie patys sąrašai
// (talpykloje 30 s). Telefone - visas ekranas su „Atšaukti“, kompiuteryje - langas viduryje (↑ ↓, ↵, Esc).
const findState = { q: "", sel: 0, rows: [], loading: null, lastFocus: null };
const findBarHTML = (ph = "Ieškoti užsakymų, prekių, nustatymų") =>
  `<button type="button" class="axFindBar" data-find>${glyph("search")}<span>${esc(ph)}</span><kbd>${IS_MAC ? "⌘K" : "Ctrl K"}</kbd></button>`;

// Vietos ir veiksmai (be duomenų bazės)
function findPlaces() {
  const out = [];
  const add = (group, title, href, ico, tone, words = "", extra = {}) => out.push({ group, title, href, ico, tone, hay: fold(`${title} ${words} ${group}`), ...extra });
  add("Veiksmai", "Naujas produktas", "admin/kvapai/naujas", "plus", "purple", "pridėti prekę sukurti");
  add("Veiksmai", "Nauja nuolaida", "admin/nuolaidos/nauja", "percent", "red", "akcija kodas rinkinys sukurti");
  add("Veiksmai", "Naujas kvapas", "admin/kvapu-sarasas/naujas", "drop", "pink", "sukurti originalas");
  add("Veiksmai", "Atnaujinti svetainę", "", "upload", "blue", "perrinkti seo paskelbti", { act: "data-adm-rebuild" });
  add("Veiksmai", "Peržiūrėti parduotuvę", "./", "eye", "black", "atidaryti svetainę");
  for (const n of Object.values(NAV)) add("Skyriai", n.name, n.href, n.ico, n.tone, n.words || "");
  add("Skyriai", "Rinkodara", "admin/rinkodara", "spark", "gold", "marketingas");
  for (const [id, name, ico] of VITRINA) add("Vitrina", name, `admin/vitrina/${id}`, ico, VITRINA_TONE[id], "vitrina pradžia");
  for (const [id, name, ico, tone] of SET_GROUPS) add("Nustatymai", name, `admin/nustatymai/${id}`, ico, tone, "nustatymai");
  return out;
}
// Duomenys: užsakymai, produktai, kvapai, nuolaidos (klaida viename - kiti vis tiek rodomi)
function findLoad() {
  findState.loading ||= Promise.allSettled([loadOrders(), loadProducts(), loadScents(), loadPromos()]).finally(() => {
    findState.loading = null;
    if (findOpen()) paintFind();
  });
  return findState.loading;
}
function findData() {
  const out = [];
  for (const o of ordersState.list)
    out.push({
      group: "Užsakymai",
      title: `${o.ref || o.id} · ${o.name || o.email || "-"}`,
      sub: `${fmtDateTime(o.created_at)} · ${centsEur(o.amount_total, o.currency)}`,
      value: statusPill(o.status),
      href: `admin/uzsakymai/${o.ref || o.id}`,
      ico: "box",
      tone: "orange",
      hay: fold([o.ref, o.name, o.email, o.phone, o.tracking].join(" ")),
      wait: o.status === "paid" || o.status === "packed"
    });
  for (const p of prodState.rows) {
    const type = VD.TYPES.find(t => t.id === (p.type || "kvepalai"))?.one || "";
    const price = (p.sizes || []).map(s => Number(s.price)).filter(Boolean);
    out.push({
      group: "Produktai",
      title: p.name || p.id,
      sub: [type, p.inspired, p.visible === false ? "paslėpta" : "", p.stock === 0 ? "išparduota" : ""].filter(Boolean).join(" · "),
      value: price.length ? `<span class="admMuted">${eur(Math.min(...price))}</span>` : "",
      href: `admin/kvapai/${p.id}`,
      lead: thumb(p),
      hay: fold([p.name, p.id, p.inspired, type, p.family].join(" "))
    });
  }
  for (const s of scentState.rows)
    out.push({ group: "Kvapai", title: s.name || s.id, sub: s.inspired || "", href: `admin/kvapu-sarasas/${s.id}`, ico: "drop", tone: "pink", hay: fold([s.name, s.id, s.inspired].join(" ")) });
  for (const r of promoState.rows) {
    const p = promoNorm(r);
    out.push({
      group: "Nuolaidos",
      title: r.label || r.name || "Nuolaida",
      sub: [p ? prDesc(p) : "", r.code ? `kodas ${r.code}` : ""].filter(Boolean).join(" · "),
      value: `<span class="admMuted">${esc(promoStatus(r).text)}</span>`,
      href: `admin/nuolaidos/${r.id}`,
      ico: promoIco(r),
      tone: "red",
      hay: fold([r.name, r.label, r.code, PROMO_KIND_NAME[r.kind]].join(" "))
    });
  }
  return out;
}
const FIND_ORDER = ["Veiksmai", "Skyriai", "Užsakymai", "Produktai", "Kvapai", "Nuolaidos", "Vitrina", "Nustatymai"];
const FIND_MAX = { Užsakymai: 8, Produktai: 8 };
function findResults(q) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) {
    // Tuščia paieška: greiti veiksmai ir laukiantys užsakymai
    const wait = findData()
      .filter(x => x.wait)
      .slice(0, 5)
      .map(x => ({ ...x, group: "Laukia išsiuntimo" }));
    return [...findPlaces().filter(x => x.group === "Veiksmai"), ...wait];
  }
  const all = [...findPlaces(), ...findData()];
  const score = x => {
    if (!words.every(w => x.hay.includes(w))) return -1;
    const t = fold(x.title);
    return (t.startsWith(words[0]) ? 3 : 0) + (t.includes(words.join(" ")) ? 2 : 0) + (x.hay.split(/\s+/).some(h => h.startsWith(words[0])) ? 1 : 0);
  };
  const hits = all.map(x => ({ x, s: score(x) })).filter(h => h.s >= 0);
  return FIND_ORDER.flatMap(g =>
    hits
      .filter(h => h.x.group === g)
      .sort((a, b) => b.s - a.s)
      .slice(0, FIND_MAX[g] || 5)
      .map(h => h.x)
  );
}

// ── Langas ──
const findOpen = () => !!$("#axFind") && !$("#axFind").hidden;
function findShell() {
  let box = $("#axFind");
  if (box) return box;
  document.body.insertAdjacentHTML(
    "beforeend",
    `<div class="axFind" id="axFind" hidden><div class="axFindScrim" data-find-close></div><div class="axFindPanel" role="dialog" aria-modal="true" aria-label="Paieška"><div class="axFindTop"><label class="axFindIn">${glyph(
      "search"
    )}<input type="search" id="axFindQ" placeholder="Užsakymas, prekė, kvapas, nuolaida…" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-controls="axFindList" aria-label="Ieškoti skydelyje" /></label><button type="button" class="axFindCancel" data-find-close>Atšaukti</button></div><div class="axFindList" id="axFindList" role="listbox" aria-label="Rezultatai"></div><p class="axFindKeys"><span><kbd>↑</kbd><kbd>↓</kbd> pasirinkti</span><span><kbd>↵</kbd> atidaryti</span><span><kbd>esc</kbd> uždaryti</span></p></div></div>`
  );
  box = $("#axFind");
  const input = $("#axFindQ", box);
  input.addEventListener("input", () => {
    findState.q = input.value;
    findState.sel = 0;
    paintFind();
  });
  input.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = findState.rows.length;
      if (!n) return;
      findState.sel = (findState.sel + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
      markFind(true);
    } else if (e.key === "Enter") {
      e.preventDefault();
      $(`.axFindRow[data-i="${findState.sel}"]`, box)?.click();
    }
  });
  box.addEventListener("click", e => {
    const t = e.target instanceof Element ? e.target : null;
    if (t?.closest("[data-find-close]")) return closeFind();
    if (t?.closest(".axFindRow")) setTimeout(closeFind, 0);
  });
  box.addEventListener("pointermove", e => {
    const r = e.target instanceof Element && e.target.closest(".axFindRow");
    if (r && Number(r.dataset.i) !== findState.sel) {
      findState.sel = Number(r.dataset.i);
      markFind(false);
    }
  });
  return box;
}
function openFind(q = "") {
  const box = findShell();
  findState.lastFocus = document.activeElement;
  box.hidden = false;
  document.documentElement.classList.add("axNoScroll", "axFinding");
  const input = $("#axFindQ", box);
  input.value = q;
  findState.q = q;
  findState.sel = 0;
  input.focus();
  paintFind();
  findLoad();
}
function closeFind() {
  const box = $("#axFind");
  if (!box || box.hidden) return;
  box.hidden = true;
  document.documentElement.classList.remove("axNoScroll", "axFinding");
  if (findState.lastFocus?.isConnected && window.matchMedia("(pointer: fine)").matches) findState.lastFocus.focus({ preventScroll: true });
}
function paintFind() {
  const list = $("#axFindList");
  if (!list) return;
  const rows = (findState.rows = findResults(findState.q));
  if (findState.sel >= rows.length) findState.sel = 0;
  let group = "";
  const html = rows
    .map((x, i) => {
      const head = x.group !== group ? `<p class="axFindGroup">${esc((group = x.group))}</p>` : "";
      const lead = x.lead || icoHTML(x.ico, x.tone);
      const inner = `${lead}<span class="axRowTxt"><b>${esc(x.title)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ""}</span>${x.value ? `<span class="axVal">${x.value}</span>` : ""}`;
      const attrs = `class="axFindRow" role="option" data-i="${i}" aria-selected="${i === findState.sel}"`;
      return head + (x.act ? `<button type="button" ${attrs} ${x.act}>${inner}</button>` : `<a ${attrs} href="${esc(x.href)}" data-nav>${inner}</a>`);
    })
    .join("");
  const busy = findState.loading && findState.q.trim();
  list.innerHTML =
    html ||
    (busy
      ? `<p class="axFindEmpty"><span class="spin"></span>Ieškoma…</p>`
      : `<p class="axFindEmpty">Nieko nerasta pagal „${esc(findState.q.trim())}“<small>Ieškokite pagal užsakymo nr., pirkėjo vardą, el. paštą, telefoną, prekę, kvapą ar nuolaidos kodą</small></p>`);
  hydrateIcons(list);
  markFind(false);
}
function markFind(scroll) {
  $$(".axFindRow", $("#axFindList")).forEach(r => {
    const on = Number(r.dataset.i) === findState.sel;
    r.setAttribute("aria-selected", String(on));
    if (on && scroll) r.scrollIntoView({ block: "nearest" });
  });
}
document.addEventListener("click", e => {
  const t = e.target instanceof Element ? e.target : null;
  const b = t?.closest("[data-find]");
  if (!b || !document.documentElement.classList.contains("isAdmin")) return;
  e.preventDefault();
  openFind();
});
// ⌘K / Ctrl+K - atidaryti / uždaryti; Esc - uždaryti (prieš kitus klavišų veiksmus)
document.addEventListener(
  "keydown",
  e => {
    if (!document.documentElement.classList.contains("isAdmin") || !$("#admMain")) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      return findOpen() ? closeFind() : openFind();
    }
    if (e.key === "Escape" && findOpen()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeFind();
    }
  },
  true
);
// Perėjus kitur (pvz. atgal naršyklėje) - langas uždaromas
window.addEventListener("popstate", closeFind);
