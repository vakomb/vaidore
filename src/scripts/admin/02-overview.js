// 02 - Šiandien: paieška (telefone), greiti veiksmai, pajamos (šiandien, 7 d., 30 d., vidutinis krepšelis), pardavimai per
// 14 d. (stulpeliai, paspaudus - dienos suma), „Prieš paleidimą“, „Reikia dėmesio“ (kiekviena eilutė veda tiesiai į darbą),
// maži likučiai, perkamiausi per 30 d., naujausi užsakymai.
const PAID = ["paid", "packed", "shipped", "delivered"];
async function renderOverview(main, _param, seq) {
  const today = new Date();
  const dateTxt = today.toLocaleDateString("lt-LT", { weekday: "long", month: "long", day: "numeric" });
  const actions = barLink("plus", "Naujas produktas", "admin/kvapai/naujas");
  const top0 = `${findBarHTML()}${quickHTML()}`;
  main.innerHTML = pageHTML({ title: "Šiandien", sub: esc(dateTxt), actions, body: top0 + loading(4) });
  hydrateIcons(main);
  const [orders, products, reviews, restock] = await Promise.all([
    sbRest(`orders?select=id,ref,status,amount_total,currency,market,created_at,items,name&created_at=gte.${daysAgo(30)}&order=created_at.desc`),
    sbRest("products?select=id,name,stock,visible,look,images&order=rank.asc"),
    sbRest("reviews?select=id&status=eq.pending"),
    sbRest("restock_requests?select=id,product_id&notified=eq.false")
  ]);
  if (stale(seq)) return;
  const paid = orders.filter(o => PAID.includes(o.status));
  const sum = from => paid.filter(o => new Date(o.created_at) >= from).reduce((s, o) => s + mkEurCents(o), 0);
  today.setHours(0, 0, 0, 0);
  const d7 = new Date(Date.now() - 7 * 864e5);
  const waiting = orders.filter(o => o.status === "paid" || o.status === "packed");
  const low = products.filter(p => p.visible !== false && p.stock != null && p.stock <= 3).sort((a, b) => a.stock - b.stock);
  const qty = new Map();
  for (const o of paid)
    for (const i of o.items || []) {
      const ids = i.picks || [i.id];
      for (const id of ids) qty.set(id, (qty.get(id) || 0) + i.qty);
    }
  const byId = new Map(products.map(p => [p.id, p]));
  const top = [...qty]
    .filter(([id]) => byId.has(id))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const company = VD.SET.company || {};
  const todo = [
    Object.entries(company).some(([, v]) => /^\[.*\]$/.test(String(v))) && ["Užpildykite įmonės rekvizitus", "admin/nustatymai/imone", "Rodomi poraštėje ir pirkimo sąlygose"],
    !products.some(p => p.images?.length) && ["Įkelkite produktų nuotraukas", "admin/kvapai", "Kol nėra - rodomas nupieštas buteliukas"]
  ].filter(Boolean);
  const kpi = (label, value, sub = "") => `<div class="admKpi"><span>${label}</span><b class="money">${value}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
  const att = (n, text, href, ico, done) =>
    navRow({ href, ico, tone: n ? "orange" : "green", title: text, sub: n ? "" : done, value: n ? `<b class="admRowNum">${n}</b>` : "" });
  const body = `${top0}<div class="admKpis">${kpi("Šiandien", centsEur(sum(today)))}${kpi("7 dienos", centsEur(sum(d7)))}${kpi("30 dienų", centsEur(sum(new Date(0))), plural(paid.length, "užsakymas", "užsakymai", "užsakymų"))}${kpi(
    "Vidutinis krepšelis",
    paid.length ? centsEur(sum(new Date(0)) / paid.length) : "-"
  )}</div>
${salesChartHTML(paid)}
${todo.length ? groupHTML(todo.map(([t, href, sub]) => navRow({ href, ico: "check", tone: "black", title: t, sub })).join(""), { head: "Prieš paleidimą" }) : ""}
<div class="axCols">
<section>${groupHTML(
    [
      att(waiting.length, "Laukia išsiuntimo", "admin/uzsakymai", "box", "Visi užsakymai išsiųsti"),
      att(reviews.length, "Atsiliepimai peržiūrai", "admin/atsiliepimai", "star", "Naujų nėra"),
      att(restock.length, "Laukia išparduotų prekių", "admin/laukia", "bell", "Niekas nelaukia")
    ].join(""),
    { head: "Reikia dėmesio" }
  )}
${
  low.length
    ? groupHTML(
        low.map(p => navRow({ href: `admin/kvapai/${p.id}`, lead: thumb(p), title: esc(p.name), value: p.stock ? pillHTML(`liko ${p.stock}`, "amber") : pillHTML("išparduota", "red") })).join(""),
        { head: "Maži likučiai" }
      )
    : ""
}</section>
<section>${groupHTML(
    orders.length
      ? orders
          .slice(0, 5)
          .map(o =>
            navRow({ href: `admin/uzsakymai/${o.ref}`, title: `${esc(o.ref)} · ${esc(o.name || "-")}`, sub: fmtDateTime(o.created_at), value: `${statusPill(o.status)}<b class="money">${centsEur(o.amount_total, o.currency)}</b>${mkTagHTML(o)}` })
          )
          .join("")
      : `<p class="axRowNote">Kai pirkėjas apmokės, užsakymas atsiras čia.</p>`,
    { head: "Naujausi užsakymai" }
  )}
${
  top.length
    ? groupHTML(
        top.map(([id, n], i) => navRow({ href: `admin/kvapai/${id}`, lead: `<b class="admRank">${i + 1}</b>${thumb(byId.get(id))}`, title: esc(byId.get(id).name), value: `<span class="admMuted">${n} vnt.</span>` })).join(""),
        { head: "Perkamiausi per 30 d." }
      )
    : ""
}</section>
</div>`;
  main.innerHTML = pageHTML({ title: "Šiandien", sub: esc(dateTxt), actions, body });
  hydrateIcons(main);
  bindSalesChart(main);
}
// Greiti veiksmai - spalvotos plytelės (telefone 4 eilėje, kompiuteryje - visi 6)
function quickHTML() {
  const q = (href, ico, tone, label, extra = "") =>
    `<${href ? `a href="${href}" data-nav` : 'button type="button"'} class="admQuick" ${extra}>${icoHTML(ico, tone, "lg")}<span>${label}</span>${href === "admin/uzsakymai" ? countBadge("orders") : ""}</${href ? "a" : "button"}>`;
  return `<nav class="admQuicks" aria-label="Greiti veiksmai">${q("admin/uzsakymai", "box", "orange", "Užsakymai")}${q("admin/kvapai/naujas", "plus", "purple", "Naujas produktas")}${q(
    "admin/nuolaidos/nauja",
    "percent",
    "red",
    "Nauja nuolaida"
  )}${q("./", "eye", "black", "Parduotuvė")}${q("admin/vitrina", "store", "gold", "Vitrina", "data-wide")}${q("", "upload", "blue", "Atnaujinti svetainę", "data-adm-rebuild data-wide")}</nav>`;
}
// Pardavimai per 14 dienų: viena spalva, šiandiena - auksinė; paspaudus / užvedus - dienos suma ir užsakymų skaičius
function salesChartHTML(paid) {
  const days = [];
  const d0 = new Date();
  d0.setHours(0, 0, 0, 0);
  for (let i = 13; i >= 0; i--) {
    const from = new Date(d0.getTime() - i * 864e5);
    const to = new Date(from.getTime() + 864e5);
    const list = paid.filter(o => {
      const t = new Date(o.created_at);
      return t >= from && t < to;
    });
    days.push({ from, sum: list.reduce((s, o) => s + mkEurCents(o), 0), n: list.length });
  }
  const max = Math.max(...days.map(d => d.sum), 1);
  const total = days.reduce((s, d) => s + d.sum, 0);
  const label = d => `${d.from.toLocaleDateString("lt-LT", { month: "short", day: "numeric" })}: ${centsEur(d.sum)} · ${plural(d.n, "užsakymas", "užsakymai", "užsakymų")}`;
  const short = d => d.from.toLocaleDateString("lt-LT", { month: "numeric", day: "numeric" });
  return `<h2 class="igHead">Pardavimai per 14 dienų</h2><section class="admChart" aria-label="Pardavimai per 14 dienų"><div class="admChartTop"><b class="money">${centsEur(total)}</b><span id="admChartCap" aria-live="polite">${esc(
    label(days[13])
  )}</span></div><div class="admBars">${days
    .map(
      (d, i) =>
        `<button type="button" class="admBar${i === 13 ? " today" : ""}${d.sum ? "" : " zero"}" style="--h:${Math.max(2, Math.round((d.sum / max) * 100))}%" data-cap="${esc(label(d))}" aria-label="${esc(label(d))}" aria-pressed="${i === 13}"><i></i></button>`
    )
    .join("")}</div><div class="admBarAxis"><span>${short(days[0])}</span><span>${short(days[7])}</span><span>Šiandien</span></div></section>`;
}
function bindSalesChart(main) {
  const box = $(".admBars", main);
  if (!box) return;
  const pick = b => {
    $$(".admBar", box).forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    $("#admChartCap", main).textContent = b.dataset.cap;
  };
  box.addEventListener("click", e => {
    const b = e.target instanceof Element && e.target.closest(".admBar");
    if (b) pick(b);
  });
  box.addEventListener("pointerover", e => {
    const b = e.pointerType === "mouse" && e.target instanceof Element && e.target.closest(".admBar");
    if (b) pick(b);
  });
}
