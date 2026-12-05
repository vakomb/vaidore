// 18 - Rinkodara (v61, admin/rinkodara): vienas centras viskam, ką mato ir kuo viliojamas pirkėjas - nuolaidos (galiojančios
// matomos iškart), vitrina (pradžios puslapis, visi puslapiai) ir naujienlaiškis. Telefone - skirtukas „Rinkodara“,
// kompiuteryje - šoninio meniu grupė „Rinkodara“ (šis ekranas pasiekiamas ir ten).
async function renderMarketing(main, _param, seq) {
  const paint = (S, promos) =>
    pageHTML({
      title: "Rinkodara",
      sub: "Augimo įrankiai, nuolaidos, vitrina ir naujienlaiškis",
      actions: `${barLink("eye", "Peržiūrėti parduotuvę", "./")}${barLink("plus", "Nauja nuolaida", "admin/nuolaidos/nauja")}`,
      cls: "axNarrow",
      body: `${groupHTML(navRow({ href: "admin/augimas", ico: "spark", tone: "gold", title: "Augimo įrankiai", sub: "Matavimas, reklama, laiškai ir parduotuvės patobulinimai - kiekvienai rinkai" }))}${promoHubHTML(promos)}${vitrinaGroupsHTML(S)}${groupHTML(navRow({ href: "admin/naujienlaiskis", ico: "mail", title: "Naujienlaiškis", sub: "Prenumeratoriai, laiškas visiems, CSV" }), {
        head: "Klientams"
      })}`
    });
  const cachedPromos = promoState.rows.length ? promoState.rows : null;
  main.innerHTML = paint(null, cachedPromos);
  hydrateIcons(main);
  const [S, promos] = await Promise.all([loadSettings().catch(() => null), loadPromos().catch(() => null)]);
  if (stale(seq)) return;
  main.innerHTML = paint(S, promos);
  hydrateIcons(main);
}
// Nuolaidų grupė: galiojančios (iki 5) - tiesiai į nuolaidą, „Visos nuolaidos“ su skaičiais, „Nauja nuolaida“
function promoHubHTML(rows) {
  const st = (rows || []).map(r => ({ r, st: promoStatus(r) }));
  const live = st.filter(x => x.st.g === "live");
  const soon = st.filter(x => x.st.g === "soon").length;
  const liveRows = live
    .slice(0, 5)
    .map(({ r }) => {
      const p = promoNorm(r);
      return navRow({ href: `admin/nuolaidos/${esc(r.id)}`, ico: promoIco(r), tone: "red", title: esc(r.label || r.name || PROMO_KIND_NAME[r.kind] || "Nuolaida"), sub: esc(p ? prDesc(p) : ""), value: pillHTML(r.code ? "Su kodu" : "Galioja", "green") });
    })
    .join("");
  const summary = rows ? [live.length ? `Galioja: ${live.length}` : "Šiuo metu negalioja nė viena", soon ? `suplanuota: ${soon}` : ""].filter(Boolean).join(" · ") : "";
  return groupHTML(
    `${liveRows}${navRow({ href: "admin/nuolaidos", ico: "percent", tone: "red", title: "Visos nuolaidos", sub: esc(summary || "Rinkiniai, pakopos, dovanos, kodai"), value: rows?.length ? `<span class="axValTxt">${rows.length}</span>` : "" })}<a class="axRow axAddRow" href="admin/nuolaidos/nauja" data-nav>${glyph("plus")}<span class="axRowTxt"><b>Nauja nuolaida</b></span></a>`,
    { head: "Nuolaidos" }
  );
}
