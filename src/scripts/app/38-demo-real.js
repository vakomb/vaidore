// 38 - v53: pamokos „Kaip naudoti“ - FILMUKAI su tikromis prekėmis. Iškarpos (tools/make-demo.py → window.VAIDORE_DEMO =
// { "<prekės id>": [adresas, plotis, aukštis, vaško spalva?, kubelio adresas?] }) sudedamos į studijos sceną (.dsc, 100 × 90
// vienetų, 1 vnt. = 1cqw), o kiekvienas žingsnis - nuoseklus kadras: iš ankstesnio kadro pabaigos (Web Animations, tik
// transform / opacity, fill: forwards). Kamera (.dsCam) priartina ir nutolina. Žingsnio pasirinkimas: ankstesni kadrai
// užbaigiami iškart (finish), pasirinktas - rodomas. Nuolatiniai efektai (liepsna, migla, bangos, dūmelis) - CSS pagal
// .dsc[data-fx]. Scena nematoma ekrane - viskas sustabdoma. Nėra iškarpos ar CSS container units - sena SVG scena (30-demo.js).
let DS_CUTS = null;
const dsCut = id => (DS_CUTS ||= window.VAIDORE_DEMO || {})[id] || null;
const dsN = v => Math.round(v * 100) / 100;
const dsU = v => `${dsN(v)}cqw`;
// Visi transform - viena forma (sklandus perėjimas tarp kadrų): poslinkis, posūkis, mastelis
const dsT = (x = 0, y = 0, r = 0, s = 1, sy = s) => `translate(${dsU(x)},${dsU(y)}) rotate(${dsN(r)}deg) scale(${dsN(s)},${dsN(sy)})`;
const DS_EASE = {
  io: "cubic-bezier(.65,0,.35,1)",
  out: "cubic-bezier(.22,1,.36,1)",
  in: "cubic-bezier(.55,0,.85,.4)",
  soft: "cubic-bezier(.45,0,.25,1)",
  lin: "linear"
};
// Kamera: s - priartinimas (≥ 1), (x; y) - vaizdo centras scenoje; vaizdas visada scenos ribose
function dsCam(s, x, y) {
  const hx = 50 / s;
  const hy = 45 / s;
  const cx = Math.min(100 - hx, Math.max(hx, x));
  const cy = Math.min(90 - hy, Math.max(hy, y));
  return `translate(${dsU(50 - s * cx)},${dsU(45 - s * cy)}) scale(${dsN(s)},${dsN(s)})`;
}
// Iškarpos vieta: x - vidurys, b - apačia, h - aukštis (scenos vienetais)
function dsBox(c, x, b, h) {
  const w = (h * c[1]) / c[2];
  return { x: x - w / 2, y: b - h, w, h, cx: x, b, X: f => x - w / 2 + w * f, Y: f => b - h + h * f };
}
// Elementas: k - raktas kadrams (data-k), (x; y) - kairys viršutinis kampas tėvo atžvilgiu, w × h; o - transform-origin,
// t - pradinis transform, op - pradinis permatomumas
function dsE(k, cls, x, y, w, h, inner = "", o = {}) {
  const st = [
    `left:${dsU(x)}`,
    `top:${dsU(y)}`,
    `width:${dsU(w)}`,
    h == null ? "" : `height:${dsU(h)}`,
    o.o ? `transform-origin:${o.o}` : "",
    o.t ? `transform:${o.t}` : "",
    o.op == null ? "" : `opacity:${o.op}`,
    o.st || ""
  ]
    .filter(Boolean)
    .join(";");
  return `<div class="dsE${cls ? ` ${cls}` : ""}"${k ? ` data-k="${k}"` : ""} style="${st}">${inner}</div>`;
}
const dsImg = (c, clip = "") =>
  `<img src="${esc(c[0])}" alt="" draggable="false" loading="lazy" decoding="async"${clip ? ` style="clip-path:${clip.includes("(") ? clip : `inset(${clip})`}"` : ""}>`;
const dsSh = (k, x, b, w, o = {}) => dsE(k, "dsSh", x - w / 2, b - w * 0.07, w, w * 0.14, "", o);
const dsFlame = (k, x, y, w, o = {}) => dsE(k, "dsFl", x - w / 2, y - w * 2.15, w, w * 2.15, "<b></b>", { o: "50% 100%", t: dsT(0, 0, 0, 0.3), op: 0, ...o });
const dsGlow = (k, x, y, w) => dsE(k, "dsGl", x - w / 2, y - w / 2, w, w, "<b></b>", { op: 0 });
const dsNight = (x, y) => dsE("night", "dsNi", -10, -10, 120, 110, "", { op: 0, st: `--nx:${dsU(x + 10)};--ny:${dsU(y + 10)}` });
const DS_WAVE = '<svg viewBox="0 0 40 60" aria-hidden="true"><path d="M9 56c-5-7 5-12 0-19s5-12 0-19"/><path d="M20 52c-5-7 5-12 0-19s5-12 0-19"/><path d="M31 56c-5-7 5-12 0-19s5-12 0-19"/></svg>';
// Kvapo bangos: [x, y (apačia), plotis]
const dsWaves = (k, pts) =>
  dsE(k, "dsWvs", 0, 0, 100, 90, pts.map(([x, y, w], i) => `<i class="dsWv" style="left:${dsU(x - w / 2)};top:${dsU(y - w * 1.5)};width:${dsU(w)};height:${dsU(w * 1.5)};--i:${i}">${DS_WAVE}</i>`).join(""), { op: 0 });
// Migla (debesėliai kyla): apačios vidurys (x; y), plotis w, pakilimas rise
const DS_DX = [-2, 3, -4, 2, -1, 4, -3, 1];
const dsMist = (k, x, y, w, rise, n = 8) =>
  dsE(k, "dsMi", x - w / 2, y - rise, w, rise, Array.from({ length: n }, (_, i) => `<b style="--i:${i};--dx:${DS_DX[i % 8]}cqw"></b>`).join(""), { op: 0, st: `--rise:${dsU(rise)}` });
// Purškimo kūgis (į kairę), prisegtas dešiniuoju kraštu prie purkštuko
const dsCone = (k, x, y, len, h) =>
  dsE(k, "dsCone", x - len, y - h / 2, len, h, `<i></i>${Array.from({ length: 26 }, (_, i) => {
    const r = 3 + ((i * 37) % 89); // atstumas nuo purkštuko, %
    const y = ((((i * 53) % 17) - 8) / 8) * (6 + r * 0.42); // kūgis plečiasi tolstant
    return `<b style="--r:${r}%;--y:${dsN(y)}%;--s:${dsN(0.32 + ((i * 7) % 5) * 0.11)}cqw;--o:${dsN(0.9 - r / 160)}"></b>`;
  }).join("")}`, { o: "100% 50%", t: dsT(0, 0, 0, 0.15, 0.25), op: 0 });
const DS_ICO = {
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/><path d="M12 5.8v1.3M18.2 12h-1.3M12 18.2v-1.3M5.8 12h1.3"/><path class="dsHand" d="M12 12V7.4"/><path d="M12 12h3.2"/></svg>',
  drop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6c-3.5 4.5-5.5 7.8-5.5 10.4a5.5 5.5 0 0 0 11 0c0-2.6-2-5.9-5.5-10.4z"/></svg>',
  cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14" rx="2.4"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M9 14.5l2 2 4-4"/></svg>',
  ruler: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M8.5 3h7M8.5 21h7"/></svg>'
};
// Titras ekrano kampe (ne scenoje - kamera jo nedidina)
const DS_HIN = { opacity: 1, transform: dsT(0, 0) };
const DS_HOUT = { opacity: 0, transform: dsT(0, -1) };
const dsHud = (k, ico, txt) => `<div class="dsHud" data-k="${k}" style="opacity:0;transform:${dsT(0, 1.4, 0, 0.96)}">${DS_ICO[ico]}<span>${esc(nb(txt))}</span></div>`;
// Dangtelio atsukimas: blizgesio juosta perbėga 3 kartus (cilindras sukasi), dangtelis po truputį kyla
const dsShine = (k, x, y, w, h) => dsE("", "dsShine", x, y, w, h, `<b data-k="${k}"></b>`);
const dsUnscrew = (cap, sh, at, up = 1.2, dur = 1350) => [
  [cap, [0.25, 0.5, 0.75, 1].map((f, i) => ({ offset: f, transform: dsT(0, -up * f, i === 3 ? 0 : i % 2 ? 1.2 : -1.2) })), dur, at, "lin"],
  [sh, [{ transform: dsT(-3, 0), opacity: 0 }, { opacity: 1, offset: 0.5 }, { transform: dsT(3, 0), opacity: 0 }], dur / 3, at, "lin", 3]
];
const DS_BURST = [
  { opacity: 0, transform: dsT(0, 0, 0, 0.15, 0.25) },
  { opacity: 1, offset: 0.16, transform: dsT(0, 0, 0, 0.62, 0.7) },
  { opacity: 0, transform: dsT(-1.5, -0.5, 0, 1.12, 1.2) }
];
const DS_PRESS = [
  { opacity: 0, transform: dsT(0, 0, 0, 0.4) },
  { opacity: 1, offset: 0.25, transform: dsT(0, 0, 0, 0.8) },
  { opacity: 0, transform: dsT(0, 0, 0, 1.7) }
];
// Lašas: krenta nuo (0; 0) iki dy ir „įsilieja“
const dsDropKF = dy => [
  { opacity: 0, transform: dsT(0, 0, 0, 0.5) },
  { opacity: 1, offset: 0.12, transform: dsT(0, 0.3, 0, 1) },
  { opacity: 1, offset: 0.86, transform: dsT(0, dy * 0.95, 0, 0.85, 1.25) },
  { opacity: 0, transform: dsT(0, dy, 0, 1.5, 0.3) }
];
const dsRot = ([x, y], a) => {
  const r = (a * Math.PI) / 180;
  return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
};
// Pora pamokai: to paties kvapo, kitaip - populiariausia (rank) su iškarpa
function demoPartner(p, type) {
  const xs = PRODUCTS.filter(x => typeOf(x) === type && dsCut(x.id)).sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
  return xs.find(x => p.scent && x.scent === p.scent) || xs[0] || null;
}
const dsName = p => (String(p?.name || "").match(/[A-ZĄČĘĖĮŠŲŪŽ0-9][A-ZĄČĘĖĮŠŲŪŽ0-9'-]{2,}/g) || [""]).pop();
let dsSeq = 0;

// ── Rekvizitai (SVG; dydis - iš elemento) ──
const DS_SVG = {
  box: (id, name, line) => `<svg viewBox="0 0 340 300" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}b" x1="0" x2="1"><stop offset="0" stop-color="#080808"/><stop offset=".42" stop-color="#222"/><stop offset=".62" stop-color="#151515"/><stop offset="1" stop-color="#060606"/></linearGradient><linearGradient id="${id}g" x1="0" x2="1"><stop offset="0" stop-color="#9c7a36"/><stop offset=".5" stop-color="#e2c785"/><stop offset="1" stop-color="#a8843d"/></linearGradient></defs>
<rect width="340" height="300" fill="url(#${id}b)"/><rect x="18" y="18" width="304" height="264" fill="none" stroke="url(#${id}g)" stroke-width="2"/><rect x="25" y="25" width="290" height="250" fill="none" stroke="url(#${id}g)" stroke-width=".8" opacity=".6"/>
<text x="170" y="104" text-anchor="middle" font-family="Georgia,'Times New Roman',serif" font-size="31" letter-spacing="7" fill="url(#${id}g)">VAIDORE</text><path d="M86 128.5h70M184 128.5h70" stroke="#c9a961" stroke-width="1.6"/><text x="170" y="135" text-anchor="middle" font-family="Georgia,serif" font-size="18" fill="url(#${id}g)">V</text>
<text x="170" y="192" text-anchor="middle" font-family="Georgia,'Times New Roman',serif" font-size="27" letter-spacing="3" fill="url(#${id}g)">${esc(name)}</text><text x="170" y="246" text-anchor="middle" font-family="Georgia,serif" font-size="11.5" letter-spacing="2.6" fill="#bfa368">${esc(line)}</text>
<path d="M0 0h340v6H0z" fill="#000" opacity=".5"/><path d="M14 0v300" stroke="#fff" stroke-opacity=".05" stroke-width="10"/></svg>`,
  lid: id => `<svg viewBox="0 0 352 66" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}l" x1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2a2a"/><stop offset=".35" stop-color="#111"/><stop offset="1" stop-color="#050505"/></linearGradient></defs><rect width="352" height="66" rx="3" fill="url(#${id}l)"/><path d="M8 52h336" stroke="#c9a35a" stroke-width="1.4" opacity=".85"/><path d="M0 3h352" stroke="#fff" stroke-opacity=".12" stroke-width="2"/></svg>`,
  neck: () => '<svg viewBox="0 0 72 50" preserveAspectRatio="none" aria-hidden="true"><path d="M7 5h58v45H7z" fill="#efe7d8" fill-opacity=".62"/><path d="M7 13h58M7 20h58M7 27h58" stroke="#8d806e" stroke-opacity=".38" stroke-width="2.2"/><rect x="3" y="1" width="66" height="7" rx="3.5" fill="#f6f1e8" fill-opacity=".9" stroke="#9a8d79" stroke-opacity=".45"/><path d="M14 9v38" stroke="#fff" stroke-opacity=".75" stroke-width="3.4"/><path d="M58 9v38" stroke="#6f6252" stroke-opacity=".18" stroke-width="3"/></svg>',
  // Aliejaus kaklelis su lašintuvu (po dangteliu)
  dropper: () => '<svg viewBox="0 0 60 80" preserveAspectRatio="none" aria-hidden="true"><path d="M8 30h44v50H8z" fill="#5b2f0d" fill-opacity=".9"/><path d="M8 38h44M8 46h44M8 54h44" stroke="#2a1405" stroke-opacity=".55" stroke-width="2.4"/><path d="M14 32v46" stroke="#ffcf8a" stroke-opacity=".35" stroke-width="3"/><path d="M12 18h36v14H12z" fill="#f4f2ee" stroke="#c9c4bb"/><path d="M22 4h16v15H22z" fill="#fbfaf7" stroke="#c9c4bb"/><path d="M26 0h8v5h-8z" fill="#fff" stroke="#c9c4bb"/><path d="M16 21v9M25 6v12" stroke="#fff" stroke-width="2.4"/></svg>',
  match: () => '<svg viewBox="0 0 220 18" aria-hidden="true"><defs><linearGradient id="dsMw" x1="0" x2="0" y2="1"><stop offset="0" stop-color="#ead2a8"/><stop offset=".5" stop-color="#d4b17c"/><stop offset="1" stop-color="#a98552"/></linearGradient><radialGradient id="dsMh" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#7a3a2a"/><stop offset=".6" stop-color="#3a140c"/><stop offset="1" stop-color="#1c0905"/></radialGradient></defs><rect x="12" y="5.5" width="206" height="7" rx="1.6" fill="url(#dsMw)"/><ellipse cx="12" cy="9" rx="12" ry="8.2" fill="url(#dsMh)"/></svg>',
  // Gesintuvas: auksinis varpelis ir ilga rankena (varpelio anga - kairėje apačioje)
  snuffer: () => '<svg viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="dsSn" x1="0" x2="1"><stop offset="0" stop-color="#7c5b22"/><stop offset=".38" stop-color="#f1dc9c"/><stop offset=".62" stop-color="#c49a45"/><stop offset="1" stop-color="#6d4f1c"/></linearGradient></defs><path d="M35 118 196 10" stroke="#a9843c" stroke-width="6" stroke-linecap="round"/><path d="M58 134c6 22 8 42 8 62H4c0-20 2-40 8-62 4-10 13-16 23-16s19 6 23 16z" fill="url(#dsSn)"/><path d="M4 196h62" stroke="#5a4116" stroke-width="3"/><circle cx="35" cy="116" r="6.5" fill="#c49a45"/><path d="M16 142c-3 18-4 34-4 50" stroke="#fff" stroke-opacity=".6" stroke-width="3.4" fill="none" stroke-linecap="round"/></svg>',
  // Dagties žirklės: apatinė dalis (su padėkliuku) ir viršutinė (sukasi apie ašį)
  trimLow: () => '<svg viewBox="0 0 320 90" aria-hidden="true"><path d="M0 47h92l12 4-12 5H6c-4 0-6-4-6-9z" fill="#161616"/><path d="M2 47h88" stroke="#fff" stroke-opacity=".22" stroke-width="2"/><path d="M104 51 226 74" stroke="#111" stroke-width="7" stroke-linecap="round"/><ellipse cx="262" cy="78" rx="32" ry="10" fill="none" stroke="#111" stroke-width="6"/></svg>',
  trimUp: () => '<svg viewBox="0 0 320 90" aria-hidden="true"><path d="M2 45h90l12-4-12-5H8c-4 0-6 4-6 9z" fill="#262626"/><path d="M6 42h84" stroke="#fff" stroke-opacity=".3" stroke-width="2"/><path d="M104 41 226 18" stroke="#1d1d1d" stroke-width="7" stroke-linecap="round"/><ellipse cx="262" cy="14" rx="32" ry="10" fill="none" stroke="#1d1d1d" stroke-width="6"/><circle cx="102" cy="46" r="5" fill="#8b8b8b"/></svg>',
  // Stiklinis ąsotis su vandeniu (snapelis - kairėje viršuje)
  jug: () => '<svg viewBox="0 0 130 160" aria-hidden="true"><defs><linearGradient id="dsJw" x1="0" x2="1"><stop offset="0" stop-color="#cfdde3"/><stop offset=".5" stop-color="#eef4f6"/><stop offset="1" stop-color="#bccdd4"/></linearGradient></defs><path d="M10 58h92l-6 92a8 8 0 0 1-8 8H24a8 8 0 0 1-8-8z" fill="url(#dsJw)" fill-opacity=".85"/><path d="M2 14c6-4 10-2 14 2h88l4 6-8 136H22L14 34C9 26 4 21 2 14z" fill="#fff" fill-opacity=".3" stroke="#8d9aa0" stroke-opacity=".55" stroke-width="2.4" stroke-linejoin="round"/><path d="M106 40c20 0 22 12 22 30s-6 34-26 36" fill="none" stroke="#8d9aa0" stroke-opacity=".6" stroke-width="6"/><path d="M28 30v118" stroke="#fff" stroke-opacity=".8" stroke-width="4"/></svg>',
  tealight: () => '<svg viewBox="0 0 94 40" aria-hidden="true"><defs><linearGradient id="dsTl" x1="0" x2="1"><stop offset="0" stop-color="#8c8c8c"/><stop offset=".3" stop-color="#f2f2f2"/><stop offset=".6" stop-color="#bdbdbd"/><stop offset="1" stop-color="#7a7a7a"/></linearGradient></defs><path d="M2 12h90v22a6 6 0 0 1-6 6H8a6 6 0 0 1-6-6z" fill="url(#dsTl)"/><ellipse cx="47" cy="12" rx="45" ry="7" fill="#d9d9d9"/><ellipse cx="47" cy="12.5" rx="40" ry="5.4" fill="#fbf9f4"/><path d="M47 12V2" stroke="#2b2b2b" stroke-width="2.4" stroke-linecap="round"/></svg>',
  // Lininė užuolaida: karnizas ir klostės
  curtain: () => `<svg viewBox="0 0 270 820" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="dsCu" x1="0" x2="1"><stop offset="0" stop-color="#e9e2d6"/><stop offset=".12" stop-color="#f8f4ee"/><stop offset=".24" stop-color="#dcd3c5"/><stop offset=".36" stop-color="#f6f1ea"/><stop offset=".5" stop-color="#d8cfc0"/><stop offset=".63" stop-color="#f7f2eb"/><stop offset=".76" stop-color="#dfd6c8"/><stop offset=".88" stop-color="#f5f0e8"/><stop offset="1" stop-color="#d9d0c2"/></linearGradient><linearGradient id="dsCs" x1="0" x2="1"><stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".1"/></linearGradient></defs><path d="M0 20h262c-6 260 6 520-4 800H0z" fill="url(#dsCu)"/><path d="M0 20h262c-6 260 6 520-4 800H0z" fill="url(#dsCs)"/><path d="M0 12h270" stroke="#1b1b1b" stroke-width="7" stroke-linecap="round"/><g fill="#1b1b1b">${[18, 70, 122, 174, 226].map(x => `<rect x="${x}" y="8" width="12" height="16" rx="5"/>`).join("")}</g></svg>`,
  // Automobilio salonas: priekinis stiklas, prietaisų skydelis, statramsčiai
  car: () => '<svg viewBox="0 0 1200 1100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="dsCk" x1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfd8dc"/><stop offset=".55" stop-color="#eef1f1"/><stop offset=".78" stop-color="#d9ddd7"/><stop offset="1" stop-color="#b9bfb6"/></linearGradient><linearGradient id="dsCd" x1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b2b2b"/><stop offset=".25" stop-color="#151515"/><stop offset="1" stop-color="#060606"/></linearGradient><filter id="dsCb"><feGaussianBlur stdDeviation="14"/></filter></defs><rect width="1200" height="1100" fill="url(#dsCk)"/><g filter="url(#dsCb)" opacity=".55"><path d="M0 700c120-40 220-60 330-40s200-50 300-60 220 30 330 20 170-30 240-20V860H0z" fill="#8f9a8e"/><path d="M0 760c180-30 380-20 600-10s420-10 600-30V900H0z" fill="#a3aba0"/></g><path d="M0 0h1200v130C900 104 300 104 0 130z" fill="#1d1d1d"/><path d="M0 0l210 0 -40 1100H0z" fill="#111"/><path d="M1200 0l-210 0 40 1100h170z" fill="#111"/><path d="M-20 850C200 790 450 768 600 768s400 22 620 82v260H-20z" fill="url(#dsCd)"/><path d="M60 852c180-46 360-64 540-64s360 18 540 64" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="4"/></svg>',
  // Galinio vaizdo veidrodėlis su laikikliu
  mirror: () => '<svg viewBox="0 0 440 150" aria-hidden="true"><defs><linearGradient id="dsMr" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#f6f8f8"/><stop offset=".4" stop-color="#c3cbce"/><stop offset=".55" stop-color="#eef2f2"/><stop offset="1" stop-color="#9ea8ac"/></linearGradient></defs><rect x="196" y="0" width="48" height="62" rx="10" fill="#1a1a1a"/><rect x="8" y="48" width="424" height="96" rx="44" fill="#151515"/><rect x="22" y="60" width="396" height="72" rx="34" fill="url(#dsMr)"/><path d="M60 122 110 70M100 124l44-48" stroke="#fff" stroke-opacity=".7" stroke-width="6" stroke-linecap="round"/></svg>'
};

// ── Filmukai. Kadras: { k: žodyno raktas, fx: nuolatiniai efektai, a: [[raktas, iki, trukmė, delsa, lengvinimas, kartai], …] } ──

// Difuzorius su lazdelėmis (5): išpakuoti → atsukti dangtelį ir ištraukti kamštelį → įmerkti lazdeles ir išskleisti →
// kvapas pasklinda (aliejus kyla lazdelėmis) → kas savaitę apversti
function dsReedFilm(p, c) {
  const id = `ds${++dsSeq}`;
  const bx = dsBox(c, 50, 82, 28);
  const P = bx.Y(0.115); // kaklelio viršus - lazdelių susikirtimas
  const L1 = 46; // virš kaklelio
  const L2 = 23; // buteliuke
  const GW = 20;
  const RW = 0.95;
  const OFF = [-3.1, -1.86, -0.62, 0.62, 1.86, 3.1];
  const ANG = [-12, -7.2, -2.4, 2.4, 7.2, 12];
  const lie = dsT(-11.5, 79.6 - P, 90); // lazdelės guli ant stalo už dėžutės
  const reeds = OFF.map((o, i) => dsE(`r${i}`, "dsReed", GW / 2 + o - RW / 2, 0, RW, L1 + L2, `<b data-k="w${i}" style="transform:${dsT(0, 0, 0, 1, 0)}"></b>`, { o: `${dsU(RW / 2)} ${dsU(L1)}` })).join("");
  const W = bx.w;
  const H = bx.h;
  const bottle = [
    dsE("neck", "dsNeck", W * 0.375, H * 0.105, W * 0.25, H * 0.15, DS_SVG.neck()),
    dsE("", "", 0, 0, W, H, dsImg(c, "22.2% 0 0 0")),
    dsE("plug", "dsPlug", W * 0.398, H * 0.082, W * 0.204, H * 0.05, "", { o: "50% 50%" }),
    dsE("cap", "", 0, 0, W, H, dsImg(c, "0 0 77.8% 0") + dsShine("capSh", W * 0.336, H * 0.024, W * 0.322, H * 0.196), { o: "50% 12%" })
  ].join("");
  const html = `${dsSh("shR", 50, 82, W * 0.98, { op: 0 })}
${dsE("reeds", "", bx.cx - GW / 2, P - L1, GW, L1 + L2, reeds, { o: `${dsU(GW / 2)} ${dsU(L1)}`, t: lie })}
${dsE("bot", "", bx.x, bx.y, W, H, bottle)}
${dsSh("shB", 50, 82.2, 40)}
${dsE("box", "dsBox", 33, 52, 34, 30.2, DS_SVG.box(id, dsName(p), "HOME DIFFUSER · 100 ML"))}
${dsE("lid", "", 32.4, 46.4, 35.2, 6.6, DS_SVG.lid(id), { o: "50% 100%" })}
${dsWaves("wv", [[37, 15, 7.5], [50, 10, 8], [63, 15, 7.5]])}`;
  const fan = a => ANG.map((g, i) => [`r${i}`, dsT(-OFF[i] * 0.85, 0, g), 900, a, "out"]);
  // suglaustos į siaurą pluoštą (telpa į kaklelį) - kišamos ir traukiamos tik taip
  const gather = (a, d = 900) => OFF.map((o, i) => [`r${i}`, dsT(-o * 0.68, 0), d, a, "io"]);
  const shots = [
    {
      k: "reed.1",
      a: [
        ["lid", dsT(0, -14, -3), 800, 250, "out"],
        ["lid", dsT(84, -46, 22), 900, 1050, "in"],
        ["bot", dsT(0, -33), 1250, 1250, "io"],
        ["box", { transform: dsT(68, 0), opacity: 0 }, 950, 2350, "in"],
        ["shB", { transform: dsT(68, 0), opacity: 0 }, 950, 2350, "in"],
        ["bot", dsT(0, 0), 1100, 3150, "io"],
        ["shR", 1, 800, 3550, "out"]
      ]
    },
    {
      k: "reed.2",
      a: [
        ["cam", dsCam(2.2, 50, 60), 1000, 0, "io"],
        ...dsUnscrew("cap", "capSh", 1000),
        ["cap", dsT(0, -8), 550, 2450, "out"],
        ["cap", dsT(19, 82.6 - bx.Y(0.222)), 950, 3000, "io"],
        ["plug", dsT(0, -2.6, -14), 380, 3050, "out"],
        ["plug", dsT(27, 82.8 - bx.Y(0.132), -180), 850, 3430, "in"],
        ["cam", dsCam(1.25, 50, 62), 1100, 3300, "io"]
      ]
    },
    {
      k: "reed.3",
      a: [
        ["cam", dsCam(1, 50, 45), 900, 0, "io"],
        // pakelti gulinčias (už buteliuko, virš kaklelio), atsukti stačiai šone, perkelti virš kaklelio ir tiesiai žemyn - į kaklelį
        ["reeds", dsT(-30, -31, 90), 950, 250, "io"],
        ...gather(250),
        ["reeds", dsT(0, -27), 1300, 1250, "io"],
        ["reeds", dsT(0, 0), 1000, 2650, "io"],
        ...fan(3700)
      ]
    },
    {
      k: "reed.4",
      fx: "wv",
      a: [["cam", dsCam(1.12, 50, 40), 4200, 0, "soft"], ...OFF.map((o, i) => [`w${i}`, dsT(0, 0, 0, 1, 0.8), 2600, 150 + i * 90, "io"]), ["wv", 1, 1000, 1500, "out"]]
    },
    {
      k: "reed.5",
      fx: "wv",
      a: [
        ["cam", dsCam(1, 50, 45), 700, 0, "io"],
        ["wv", 0, 500, 0, "io"],
        ...gather(0, 600),
        ["reeds", dsT(0, -27), 900, 600, "io"],
        ["reeds", dsT(0, -50, 180), 1100, 1550, "io"],
        ["reeds", dsT(0, -L2, 180), 950, 2700, "io"],
        // apverstos lazdelės kertasi kaklelyje kitu tašku (L2 nuo buvusio viršaus)
        ...ANG.map((g, i) => {
          const r = (g * Math.PI) / 180;
          return [`r${i}`, dsT(-L2 * Math.sin(r) - OFF[i] * 0.85, -L2 + L2 * Math.cos(r), g), 900, 3700, "out"];
        }),
        ["week", DS_HIN, 500, 3900, "out"],
        ["wv", 1, 900, 4300, "out"]
      ]
    }
  ];
  return { html, hud: dsHud("week", "cal", t("film.hud.week")), modes: { reed: shots } };
}

// Kvapni žvakė (4): uždegti degtuku → pirmą kartą - kol ištirps visas paviršius → užgesinti gesintuvu → patrumpinti dagtį
function dsCandleFilm(p, c) {
  const bx = dsBox(c, 50, 82, 44);
  const W = bx.X(0.498);
  const WT = bx.Y(0.049);
  const SY = bx.Y(0.137);
  const ww = bx.w * 0.182;
  const head = [W + ww / 2 + 0.6, WT - 1.2];
  const html = `${dsGlow("glow", W, WT - 4, 74)}${dsSh("sh", 50, 82, bx.w * 1.02)}
${dsE("", "", bx.x, bx.y, bx.w, bx.h, dsImg(c))}
${dsE("pool", "dsPool", W - bx.w * 0.42, SY - bx.h * 0.036, bx.w * 0.84, bx.h * 0.072, "", { t: dsT(0, 0, 0, 0.16, 0.3), op: 0 })}
${dsE("", "", bx.x, bx.y, bx.w, bx.h, dsImg(c, "4.2% 40.4% 85% 40.4%"))}
${dsE("char", "dsChar", W - ww / 2, WT - 1.3, ww, 1.7, "", { op: 0, o: "50% 100%" })}
${dsNight(W, WT - 4)}${dsGlow("glow2", W, WT - 4, 30)}
${dsFlame("flame", W, WT + 0.4, 4.6)}
${dsE("smoke", "dsSm", W - 3, WT - 16, 6, 16, '<svg viewBox="0 0 20 60" aria-hidden="true"><path d="M10 58c-6-7 6-12 0-19s6-12 0-19-5-10 0-17"/></svg>', { op: 0 })}
${dsE("snuf", "", W - 3.5, WT + 1.4 - 20, 20, 20, DS_SVG.snuffer(), { t: dsT(60, -50, 20) })}
${dsE("trim", "", W - ww / 2 - 1.6, WT + 0.2 - 4.5, 32, 9, DS_SVG.trimLow() + dsE("trimJ", "", 0, 0, 32, 9, DS_SVG.trimUp(), { o: `${dsU(10.2)} ${dsU(4.6)}`, t: dsT(0, 0, 11) }), { t: dsT(70, 8) })}
${dsE("match", "", head[0] - 1.2, head[1] - 1, 24, 2, DS_SVG.match() + dsFlame("mfl", 1.2, 1, 2.6, { t: dsT(0, 0, 22), op: 1 }), { o: `${dsU(1.2)} 50%`, t: dsT(60, -20, -8) })}`;
  const shots = [
    {
      k: "candle.1",
      fx: "fl",
      a: [
        ["cam", dsCam(1.3, 50, 50), 1200, 0, "io"],
        ["match", dsT(0, 0, -22), 1250, 300, "out"],
        ["flame", { opacity: 1, transform: dsT(0, 0, 0, 1) }, 800, 1500, "out"],
        ["glow", 1, 1400, 1500, "out"],
        ["glow2", 1, 1000, 1500, "out"],
        ["night", 1, 1600, 1700, "io"],
        ["match", dsT(64, -26, -6), 1100, 2300, "in"],
        ["mfl", { opacity: 0, transform: dsT(0, -0.6, 22, 0.4) }, 350, 2700, "in"]
      ]
    },
    {
      k: "candle.2",
      fx: "fl ck",
      a: [
        ["cam", dsCam(1.9, 50, 46), 1100, 0, "io"],
        ["hrs", DS_HIN, 500, 700, "out"],
        ["pool", { opacity: 1, transform: dsT(0, 0, 0, 1) }, 3200, 600, "soft"],
        ["hrs", DS_HOUT, 400, 4300, "in"]
      ]
    },
    {
      k: "candle.3",
      fx: "fl sm",
      a: [
        ["cam", dsCam(1.4, 50, 46), 900, 0, "io"],
        ["snuf", dsT(0, 0), 1100, 300, "io"],
        ["flame", { opacity: 0, transform: dsT(0, 0.4, 0, 0.5, 0.3) }, 450, 1350, "in"],
        ["glow2", 0, 700, 1350, "io"],
        ["glow", 0, 1100, 1350, "io"],
        ["night", 0, 1300, 1450, "io"],
        ["char", 1, 400, 1500, "io"],
        ["pool", 0, 1600, 1700, "io"],
        ["snuf", dsT(60, -50, 20), 1100, 2000, "in"],
        ["smoke", 1, 500, 2050, "out"],
        ["smoke", 0, 1200, 3600, "io"]
      ]
    },
    {
      k: "candle.4",
      a: [
        ["cam", dsCam(2.3, 50, 43), 1000, 0, "io"],
        ["trim", dsT(0, 0), 1200, 500, "out"],
        ["trimJ", dsT(0, 0), 220, 1850, "in"],
        ["char", { transform: dsT(1.4, 1.2, 18, 0.9), opacity: 0 }, 600, 2080, "in"],
        ["mm", DS_HIN, 500, 2200, "out"],
        ["trim", dsT(70, 8), 1100, 2800, "in"],
        ["cam", dsCam(1, 50, 45), 1200, 3700, "io"],
        ["mm", DS_HOUT, 400, 4300, "in"]
      ]
    }
  ];
  return { html, hud: dsHud("hrs", "clock", t("film.hud.hours")) + dsHud("mm", "ruler", "5 mm"), modes: { candle: shots } };
}

// Aromatinis aliejus + elektrinis difuzorius (4): įpilti vandens → įlašinti aliejaus → uždaryti ir įjungti → migla
function dsMistFilm(dc, oc) {
  const dx = dsBox(dc, 36, 82, 54);
  const ox = dsBox(oc, 78, 82, 25);
  const top = dx.Y(0.165);
  const spout = [dx.cx + 1.6, top - 13];
  const ctr = [ox.cx, ox.y + ox.h / 2];
  const tipL = [0, ox.Y(0.06) - ctr[1]];
  const tw = dsRot(tipL, 150);
  const goal = [dx.cx + 0.6 - tw[0] - ctr[0], top - 2.5 - tw[1] - ctr[1]];
  const tip = [ctr[0] + goal[0] + tw[0], ctr[1] + goal[1] + tw[1]];
  const OW = ox.w;
  const OH = ox.h;
  const oil = [
    dsE("", "", OW * 0.25, OH * 0.03, OW * 0.5, OH * 0.34, DS_SVG.dropper()),
    dsE("", "", 0, 0, OW, OH, dsImg(oc, "33.5% 0 0 0"))
  ].join("");
  // dangtelis - atskirai nuo buteliuko: nusuktas lieka ant stalo, kol lašinama
  const html = `${dsSh("shD", dx.cx, 82, dx.w * 1.04)}${dsSh("shO", ox.cx, 82, OW * 1.05)}
${dsE("", "dsOpen", dx.cx - dx.w * 0.43, top - 1.3, dx.w * 0.86, 2.6, dsE("rip", "dsRip", dx.w * 0.33, 0.2, dx.w * 0.2, 2.2, "<b></b><b></b>", { op: 0 }))}
${dsE("", "", dx.x, dx.y, dx.w, dx.h, dsImg(dc, "16.5% 0 0 0"))}
${dsE("disp", "dsDisp", dx.X(0.5) - 9, dx.Y(0.715) - 5.5, 18, 11, "", { op: 0 })}
${dsE("press", "dsPress", dx.X(0.31) - 2, dx.Y(0.845) - 2, 4, 4, "", { op: 0 })}
${dsE("lid", "", dx.x, dx.y, dx.w, dx.h, dsImg(dc, "0 0 83.5% 0"), { o: "50% 8%" })}
${dsNight(dx.cx, dx.Y(0.3))}
${dsMist("mist", dx.cx, dx.Y(0.02), 30, 28, 12)}
${dsE("oil", "", ox.x, ox.y, OW, OH, oil)}
${dsE("oilC", "", ox.x, ox.y, OW, OH, dsImg(oc, "0 0 66.5% 0") + dsShine("oilSh", OW * 0.13, OH * 0.02, OW * 0.74, OH * 0.22), { o: "50% 18%" })}
${[0, 1, 2].map(i => dsE(`d${i}`, "dsDrop", tip[0] - 0.65, tip[1], 1.3, 1.8, "", { op: 0 })).join("")}
${dsE("strm", "dsStream", spout[0] - 0.55, spout[1], 1.1, top - spout[1] + 0.6, "", { o: "50% 0", t: dsT(0, 0, 0, 1, 0), op: 0 })}
${dsE("jug", "", spout[0] - 0.6, spout[1] - 1.6, 13, 16, DS_SVG.jug(), { o: `${dsU(0.6)} ${dsU(1.6)}`, t: dsT(70, -14) })}
${dsWaves("wv", [[22, 26, 7.5], [50, 18, 7.5], [64, 30, 7]])}`;
  const dy = top - tip[1];
  const shots = [
    {
      k: "mist.1",
      fx: "rp",
      a: [
        ["cam", dsCam(1.3, 44, 40), 1000, 0, "io"],
        ["lid", dsT(0, -7, -4), 650, 400, "out"],
        ["lid", dsT(-48, -22, -14), 900, 1050, "in"],
        ["jug", dsT(0, 0, -62), 1300, 1400, "io"],
        ["strm", { opacity: 1, transform: dsT(0, 0, 0, 1, 1) }, 450, 2600, "in"],
        ["rip", 1, 400, 2900, "out"],
        ["strm", 0, 400, 3800, "io"],
        ["jug", dsT(70, -14), 1100, 3900, "in"]
      ]
    },
    {
      k: "mist.2",
      fx: "rp",
      a: [
        ["cam", dsCam(1.55, 66, 56), 1000, 0, "io"],
        ...dsUnscrew("oilC", "oilSh", 900, 1),
        ["oilC", dsT(0, -5), 450, 2250, "out"],
        ["oilC", dsT(12.5, 82.6 - ox.Y(0.335)), 800, 2700, "io"],
        ["cam", dsCam(1.12, 50, 41), 1100, 3100, "io"],
        ["oil", dsT(goal[0], goal[1], 150), 1300, 3150, "io"],
        ...[0, 1, 2].map(i => [`d${i}`, dsDropKF(dy), 560, 4550 + i * 420, "in"]),
        ["drp", DS_HIN, 500, 4500, "out"],
        ["oil", dsT(0, 0), 1050, 5850, "io"],
        ["cam", dsCam(1.5, 70, 56), 900, 6000, "io"],
        ["oilC", dsT(0, -5), 600, 6900, "io"],
        ["oilC", dsT(0, 0, 0), 450, 7500, "in"],
        ["drp", DS_HOUT, 400, 7300, "in"]
      ]
    },
    {
      k: "mist.3",
      fx: "mi",
      a: [
        ["cam", dsCam(1.25, 40, 40), 900, 0, "io"],
        ["lid", dsT(0, -7, -3), 900, 300, "io"],
        ["rip", 0, 400, 600, "io"],
        ["lid", dsT(0, 0), 500, 1200, "in"],
        ["cam", dsCam(2.1, 34, 69), 1100, 1800, "io"],
        ["press", DS_PRESS, 700, 3050, "out"],
        ["disp", 1, 700, 3200, "out"],
        ["cam", dsCam(1.05, 44, 45), 1200, 4100, "io"],
        ["mist", 1, 1200, 4500, "out"]
      ]
    },
    {
      k: "mist.4",
      fx: "mi wv",
      a: [["night", 0.45, 1500, 0, "io"], ["wv", 1, 1200, 800, "out"], ["cam", dsCam(1, 50, 45), 4000, 0, "soft"]]
    }
  ];
  return { html, hud: dsHud("drp", "drop", t("film.hud.drops")), modes: { mist: shots } };
}

// Namų purškiklis (3): purkšti į orą → ant užuolaidų iš 30 cm → prieš svečius (kvapas pasklinda)
function dsSprayFilm(p, c) {
  const bx = dsBox(c, 66, 82, 62);
  const W = bx.w;
  const H = bx.h;
  const NZ = [W * 0.17, H * 0.032]; // purkštukas (butelio dėžutės atžvilgiu)
  const nz = [bx.x + NZ[0], bx.y + NZ[1]];
  const CUR = 27;
  const notch = "polygon(0 0,100% 0,100% 100%,0 100%,0 22.5%,30.5% 22.5%,30.5% 8.6%,0 8.6%)";
  const inner = [
    dsCone("b1", NZ[0], NZ[1], 26, 13),
    dsCone("b2", NZ[0], NZ[1], nz[0] - CUR, 15),
    dsE("", "", 0, 0, W, H, dsImg(c, notch)),
    dsE("trig", "", 0, 0, W, H, dsImg(c, "8.6% 69.5% 77.5% 0"), { o: "27% 10%" })
  ].join("");
  const dots = Array.from({ length: 14 }, (_, i) => `<b style="left:${dsU(4 + ((i * 7) % 19))};top:${dsU(6 + ((i * 11) % 30))};--i:${i}"></b>`).join("");
  const html = `${dsE("cur", "dsCur", 0, 7, CUR, 77, DS_SVG.curtain() + dsE("dots", "dsDots", 0, nz[1] - 21, CUR, 34, dots, { op: 0 }), { t: dsT(-31, 0) })}
${dsSh("sh", bx.cx, 82, W * 0.9)}
${dsE("spr", "", bx.x, bx.y, W, H, inner, { o: "55% 100%" })}
${dsE("hz", "dsHz", nz[0] - 26, nz[1] - 9, 24, 18, "<b></b><b></b><b></b><b></b>", { op: 0 })}
${dsE("meas", "dsMeas", CUR, nz[1] - 7.5, nz[0] - CUR, 3, `<span>${esc(nb("30 cm"))}</span>`, { op: 0 })}
${dsWaves("wv", [[22, 40, 7.5], [40, 30, 8], [58, 44, 7], [84, 18, 7]])}`;
  const pump = (at, cone) => [
    ["trig", dsT(0, 0, 9), 160, at, "in"],
    ["trig", dsT(0, 0, 0), 240, at + 160, "out"],
    [cone, DS_BURST, cone === "b2" ? 1500 : 1250, at + 20, "out"]
  ];
  const shots = [
    {
      k: "spray.1",
      fx: "hz",
      a: [
        ["cam", dsCam(1.35, 56, 40), 1000, 0, "io"],
        ["spr", dsT(-1, -3, -5), 900, 300, "io"],
        ["sh", { opacity: 0.5, transform: dsT(0, 0, 0, 0.85) }, 900, 300, "io"],
        ...pump(1400, "b1"),
        ...pump(2500, "b1"),
        ["hz", 1, 900, 1700, "out"],
        ["hz", 0, 1400, 3500, "io"]
      ]
    },
    {
      k: "spray.2",
      a: [
        ["cam", dsCam(1, 50, 45), 1000, 0, "io"],
        ["cur", dsT(0, 0), 1300, 200, "out"],
        ["spr", dsT(0, 0), 900, 300, "io"],
        ["sh", { opacity: 1, transform: dsT(0, 0) }, 900, 300, "io"],
        ["meas", 1, 500, 1500, "out"],
        ...pump(2300, "b2"),
        ["dots", 1, 700, 2800, "out"],
        ["meas", 0, 500, 4300, "io"]
      ]
    },
    {
      k: "spray.3",
      fx: "wv cw",
      a: [
        ["cam", dsCam(1.08, 48, 44), 4200, 0, "soft"],
        ["wv", 1, 1200, 300, "out"],
        ["min", DS_HIN, 500, 800, "out"],
        ["dots", 0, 2000, 2000, "io"],
        ["min", DS_HOUT, 400, 4300, "in"]
      ]
    }
  ];
  return { html, hud: dsHud("min", "clock", t("film.hud.min")), modes: { spray: shots } };
}

// Aromalempa + kaitinamas vaškas (4): išspausti kubelį → įdėti į dubenėlį → uždegti žvakutę → vaškas tirpsta;
// aliejus (3-5 lašai vandenyje): įpilti vandens → įlašinti → uždegti → kvapas
function dsBurnerFilm(mc, wc, oc, wcol) {
  const mx = dsBox(mc, 40, 82, 40);
  const BC = [mx.X(0.5), mx.Y(0.055)];
  const TEA = [mx.X(0.415), mx.Y(0.765)]; // ant delno grindų, rankos angos viduryje
  const TW = mx.w * 0.26;
  const wick = [TEA[0], TEA[1] - TW * 0.42 * 0.95];
  const head = [wick[0] + 1.7, wick[1] - 1];
  const pool = (k, cls, st = "") => dsE(k, cls, BC[0] - mx.w * 0.3, BC[1] - 1.3, mx.w * 0.6, 2.6, "", { t: dsT(0, 0, 0, 0.3, 0.4), op: 0, st });
  let wax = "";
  let wshots = null;
  if (wc) {
    const wx = dsBox(wc, 81, 82, 31);
    const CB = { x: wx.w * 0.117, y: wx.h * 0.203, w: wx.w * 0.361, h: wx.h * 0.234 };
    const c0 = [wx.x + CB.x + CB.w / 2, wx.y + CB.y + CB.h / 2];
    const tgt = [BC[0] - c0[0], BC[1] + 0.4 - c0[1]];
    const cube = wc[4] ? dsImg([wc[4]]) : dsImg(wc, "20.3% 52.2% 56.3% 11.7%");
    wax = `<div class="dsOnly" data-only="wax">${dsSh("shW", wx.cx, 82, wx.w * 1.04)}
${dsE("pack", "", wx.x, wx.y, wx.w, wx.h, `<img src="${esc(wc[0])}" alt="" draggable="false" loading="lazy" decoding="async">${dsE("cell", "dsCell", CB.x, CB.y, CB.w, CB.h, "", { op: 0 })}${dsE("cube", "", CB.x, CB.y, CB.w, CB.h, dsE("cubeM", "", 0, 0, CB.w, CB.h, cube, { o: "50% 100%" }))}${dsE("", "", 0, 0, wx.w, wx.h, dsImg(wc, "38.5% 22% 7% 22%"))}`, { o: "50% 100%" })}</div>`;
    wshots = [
      {
        k: "wax.1",
        a: [
          ["cam", dsCam(1.9, 80, 62), 1000, 0, "io"],
          ["pack", dsT(0, 0, -5), 600, 900, "io"],
          ["cube", [{ offset: 0.35, transform: dsT(0, 0.3, 0, 0.97) }, { transform: dsT(-0.4, -5.8, -9, 1.04) }], 900, 1400, "out"],
          ["cell", 1, 250, 1700, "io"],
          ["pack", dsT(0, 0), 600, 2400, "io"]
        ]
      },
      {
        k: "wax.2",
        a: [
          ["cam", dsCam(1.2, 52, 52), 1000, 0, "io"],
          ["cube", [{ offset: 0.55, transform: dsT(tgt[0] * 0.55, tgt[1] - 8, -16, 1) }, { transform: dsT(tgt[0], tgt[1], 0, 0.82) }], 1700, 300, "io"],
          ["cube", dsT(tgt[0], tgt[1] + 0.3, 0, 0.85, 0.78), 140, 2000, "in"],
          ["cube", dsT(tgt[0], tgt[1], 0, 0.82), 260, 2140, "out"]
        ]
      }
    ];
  }
  let oil = "";
  let oshots = null;
  const spout = [BC[0] + 2.2, BC[1] - 13];
  if (oc) {
    const ox = dsBox(oc, 83, 82, 26);
    const OW = ox.w;
    const OH = ox.h;
    const ctr = [ox.cx, ox.y + OH / 2];
    const tw = dsRot([0, ox.Y(0.06) - ctr[1]], 150);
    const goal = [BC[0] + 1 - tw[0] - ctr[0], BC[1] - 8 - tw[1] - ctr[1]];
    const tip = [ctr[0] + goal[0] + tw[0], ctr[1] + goal[1] + tw[1]];
    const body = [
      dsE("", "", OW * 0.25, OH * 0.03, OW * 0.5, OH * 0.34, DS_SVG.dropper()),
      dsE("", "", 0, 0, OW, OH, dsImg(oc, "33.5% 0 0 0"))
    ].join("");
    oil = `<div class="dsOnly" data-only="oil">${dsSh("shO", ox.cx, 82, OW * 1.05)}${dsE("oil", "", ox.x, ox.y, OW, OH, body)}
${dsE("oilC", "", ox.x, ox.y, OW, OH, dsImg(oc, "0 0 66.5% 0") + dsShine("oilSh", OW * 0.13, OH * 0.02, OW * 0.74, OH * 0.22), { o: "50% 18%" })}
${[0, 1, 2].map(i => dsE(`d${i}`, "dsDrop", tip[0] - 0.6, tip[1], 1.2, 1.7, "", { op: 0 })).join("")}
${dsE("strm", "dsStream", spout[0] - 0.5, spout[1], 1, BC[1] - spout[1] + 0.4, "", { o: "50% 0", t: dsT(0, 0, 0, 1, 0), op: 0 })}
${dsE("jug", "", spout[0] - 0.6, spout[1] - 1.6, 13, 16, DS_SVG.jug(), { o: `${dsU(0.6)} ${dsU(1.6)}`, t: dsT(70, -14) })}</div>`;
    const dy = BC[1] - tip[1];
    oshots = [
      {
        k: "oil.1",
        a: [
          ["cam", dsCam(1.4, 50, 44), 1000, 0, "io"],
          ["jug", dsT(0, 0, -62), 1300, 300, "io"],
          ["strm", { opacity: 1, transform: dsT(0, 0, 0, 1, 1) }, 400, 1500, "in"],
          ["wat", { opacity: 1, transform: dsT(0, 0, 0, 1) }, 1400, 1700, "soft"],
          ["strm", 0, 350, 2900, "io"],
          ["jug", dsT(70, -14), 1000, 3000, "in"]
        ]
      },
      {
        k: "oil.2",
        a: [
          ["cam", dsCam(1.6, 72, 60), 1000, 0, "io"],
          ...dsUnscrew("oilC", "oilSh", 900, 1),
          ["oilC", dsT(0, -5), 450, 2250, "out"],
          ["oilC", dsT(-9, 82.6 - ox.Y(0.335)), 800, 2700, "io"],
          ["cam", dsCam(1.3, 54, 40), 1100, 3100, "io"],
          ["oil", dsT(goal[0], goal[1], 150), 1300, 3150, "io"],
          ...[0, 1, 2].map(i => [`d${i}`, dsDropKF(dy), 560, 4550 + i * 420, "in"]),
          ["drp", DS_HIN, 500, 4500, "out"],
          ["oil", dsT(0, 0), 1050, 5850, "io"],
          ["cam", dsCam(1.6, 74, 60), 900, 6000, "io"],
          ["oilC", dsT(0, -5), 600, 6900, "io"],
          ["oilC", dsT(0, 0, 0), 450, 7500, "in"],
          ["drp", DS_HOUT, 400, 7300, "in"]
        ]
      }
    ];
  }
  const html = `${dsGlow("glow", TEA[0], TEA[1] - 8, 56)}${dsSh("shM", mx.cx, 82, mx.w * 0.92)}
${dsE("", "", mx.x, mx.y, mx.w, mx.h, dsImg(mc))}
${pool("pool", "dsPool dsWax", `--c:${esc(wcol || "#e7c9a5")}`)}${pool("wat", "dsPool dsWater")}
${dsE("tea", "", TEA[0] - TW / 2, TEA[1] - TW * 0.42, TW, TW * 0.42, DS_SVG.tealight(), { t: dsT(-9, 0), op: 0 })}
${dsNight(TEA[0], TEA[1] - 8)}${dsGlow("glow2", wick[0], wick[1] - 3, 22)}
${dsFlame("tfl", wick[0], wick[1] + 0.3, 2.5)}
${wax}
${dsE("", "", mx.x, mx.y, mx.w, mx.h, dsImg(mc, "8.5% 12% 54% 12%"))}
${oil}
${dsE("match", "", head[0] - 1.2, head[1] - 1, 24, 2, DS_SVG.match() + dsFlame("mfl", 1.2, 1, 2.6, { t: dsT(0, 0, 22), op: 1 }), { o: `${dsU(1.2)} 50%`, t: dsT(80, -40, -8) })}
${dsWaves("wv", [[BC[0] - 9, BC[1] - 3, 7.5], [BC[0] + 1, BC[1] - 7, 8], [BC[0] + 11, BC[1] - 3, 7.5]])}`;
  const light = k => ({
    k,
    fx: "fl",
    a: [
      ["cam", dsCam(1.6, 38, 60), 900, 0, "io"],
      ["tea", { opacity: 1, transform: dsT(0, 0) }, 900, 400, "out"],
      ["match", dsT(0, 0, -24), 1100, 1100, "out"],
      ["tfl", { opacity: 1, transform: dsT(0, 0, 0, 1) }, 700, 2200, "out"],
      ["glow", 1, 1200, 2200, "out"],
      ["glow2", 1, 800, 2200, "out"],
      ["night", 0.85, 1400, 2300, "io"],
      ["match", dsT(82, -42, -6), 1100, 2800, "in"],
      ["mfl", { opacity: 0, transform: dsT(0, -0.6, 22, 0.4) }, 300, 3200, "in"]
    ]
  });
  const modes = {};
  if (wshots)
    modes.wax = [
      ...wshots,
      light("wax.3"),
      {
        k: "wax.4",
        fx: "fl wv",
        a: [
          ["cam", dsCam(2, BC[0], BC[1] + 5), 1200, 0, "io"],
          ["cubeM", { transform: dsT(0, 0, 0, 0.9, 0.12), opacity: 0 }, 3000, 500, "soft"],
          ["pool", { opacity: 1, transform: dsT(0, 0, 0, 1) }, 2800, 800, "soft"],
          ["cam", dsCam(1.05, 52, 47), 1600, 3500, "io"],
          ["wv", 1, 1000, 4000, "out"]
        ]
      }
    ];
  if (oshots)
    modes.oil = [
      ...oshots,
      light("oil.3"),
      { k: "oil.4", fx: "fl wv", a: [["cam", dsCam(1.3, 42, 52), 1200, 0, "io"], ["wv", 1, 1000, 900, "out"], ["cam", dsCam(1.05, 52, 47), 2600, 1400, "soft"]] }
    ];
  return { html, hud: dsHud("drp", "drop", t("film.hud.drops")), modes };
}

// Automobilio kvapas (4): atsukti kamštelį, išimti kamštuką, užsukti → apversti 2-3 s → pakabinti ant veidrodėlio →
// sustiprinti - apversti vėl
function dsCarFilm(p, c) {
  const bx = dsBox(c, 50, 82, 56);
  const W = bx.w;
  const H = bx.h;
  const CORD = [0.633, 0.022];
  const cw = [bx.X(CORD[0]), bx.Y(CORD[1])];
  const hang = [50 - cw[0], 11 - cw[1]];
  const org = `${CORD[0] * 100}% ${CORD[1] * 100}%`;
  const bottle = [
    dsE("", "dsNeckS", W * 0.37, H * 0.535, W * 0.26, H * 0.05),
    dsE("", "", 0, 0, W, H, dsImg(c, "55% 0 0 0")),
    dsE("capC", "", 0, 0, W, H, dsImg(c, "0 0 45.5% 0") + dsShine("capSh", W * 0.14, H * 0.357, W * 0.72, H * 0.18) + dsE("soak", "dsSoak", W * 0.14, H * 0.36, W * 0.72, H * 0.18, "", { o: "50% 100%", t: dsT(0, 0, 0, 1, 0), op: 0 }), { o: "50% 45%" })
  ].join("");
  const html = `${dsE("cbg", "dsCarBg", -10, -10, 120, 110, DS_SVG.car(), { op: 0 })}
${dsSh("sh", 50, 82, W * 1.0)}
${dsE("plug", "dsPlug", bx.X(0.4), bx.Y(0.503), W * 0.2, H * 0.035, "", { o: "50% 50%" })}
${dsE("carH", "", bx.x, bx.y, W, H, dsE("carS", "", 0, 0, W, H, dsE("car", "", 0, 0, W, H, bottle), { o: org }), { o: org })}
${dsE("mir", "", 25, -1, 50, 17, DS_SVG.mirror(), { op: 0 })}
${dsWaves("wv", [[26, 46, 7.5], [74, 40, 7.5], [64, 62, 6.5]])}`;
  const H0 = dsT(hang[0], hang[1], 0, 0.84);
  const swing = [7, -5, 3, -1.5, 0].map((g, i) => ({ offset: [0.18, 0.42, 0.64, 0.84, 1][i], transform: dsT(hang[0], hang[1], g, 0.84), easing: "ease-in-out" }));
  const shots = [
    {
      k: "car.1",
      a: [
        ["cam", dsCam(1.55, 50, 45), 1000, 0, "io"],
        ...dsUnscrew("capC", "capSh", 900),
        ["capC", dsT(0, -8), 500, 2250, "out"],
        ["capC", dsT(14, -6, 10), 700, 2750, "io"],
        ["plug", dsT(0, -2.6, -14), 320, 2900, "out"],
        ["plug", dsT(-16, 83.2 - bx.Y(0.55), -180), 800, 3220, "in"],
        ["capC", dsT(0, -1.2), 750, 3900, "io"],
        ["capC", dsT(0, 0), 700, 4650, "lin"],
        ["cam", dsCam(1.2, 50, 52), 1000, 4800, "io"]
      ]
    },
    {
      k: "car.2",
      fx: "ck",
      a: [
        ["cam", dsCam(1.25, 50, 50), 800, 0, "io"],
        ["sh", { opacity: 0.4, transform: dsT(0, 0, 0, 0.7) }, 600, 400, "io"],
        ["car", dsT(0, -8, 180), 1200, 500, "io"],
        ["sec", DS_HIN, 500, 1500, "out"],
        ["soak", { opacity: 1, transform: dsT(0, 0, 0, 1, 1) }, 2000, 1600, "soft"],
        ["car", dsT(0, 0), 1200, 3800, "io"],
        ["soak", 0, 900, 4300, "io"],
        ["sec", DS_HOUT, 400, 4200, "in"],
        ["sh", { opacity: 1, transform: dsT(0, 0) }, 600, 4500, "io"]
      ]
    },
    {
      k: "car.3",
      fx: "sw wv dk",
      a: [
        ["cam", dsCam(1, 50, 45), 800, 0, "io"],
        ["cbg", 1, 1100, 200, "io"],
        ["mir", 1, 900, 400, "io"],
        ["plug", 0, 500, 200, "io"],
        ["sh", 0, 500, 200, "io"],
        ["carH", H0, 1500, 600, "io"],
        ["carH", swing, 2600, 2100, "lin"],
        ["wv", 1, 1000, 3500, "out"]
      ]
    },
    {
      k: "car.4",
      fx: "sw wv ck dk",
      a: [
        ["cam", dsCam(1.35, 50, 36), 900, 0, "io"],
        ["carH", dsT(hang[0] - 6, hang[1] + 8, 0, 0.84), 800, 300, "io"],
        ["car", dsT(0, 0, 180), 1000, 1100, "io"],
        ["sec", DS_HIN, 500, 1800, "out"],
        ["car", dsT(0, 0), 1000, 3300, "io"],
        ["sec", DS_HOUT, 400, 3600, "in"],
        ["carH", H0, 900, 4300, "io"],
        ["cam", dsCam(1, 50, 45), 1000, 4800, "io"]
      ]
    }
  ];
  return { html, hud: dsHud("sec", "clock", "2-3 s"), modes: { car: shots } };
}

const DS_FILMS = {
  difuzoriai: (p, c) => dsReedFilm(p, c),
  zvakes: (p, c) => dsCandleFilm(p, c),
  purskikliai: (p, c) => dsSprayFilm(p, c),
  "automobiliu-kvapai": (p, c) => dsCarFilm(p, c),
  aliejai: (p, c) => {
    const d = demoPartner(p, "elektriniai-difuzoriai");
    return d ? dsMistFilm(dsCut(d.id), c) : null;
  },
  "elektriniai-difuzoriai": (p, c) => {
    const o = demoPartner(p, "aliejai");
    return o ? dsMistFilm(c, dsCut(o.id)) : null;
  },
  vaskai: (p, c) => {
    const m = demoPartner(p, "aromalempos");
    return m ? dsBurnerFilm(dsCut(m.id), c, null, c[3]) : null;
  },
  aromalempos: (p, c) => {
    const w = demoPartner(p, "vaskai");
    const o = demoPartner(p, "aliejai");
    const wc = w && dsCut(w.id);
    return wc || o ? dsBurnerFilm(c, wc, o && dsCut(o.id), wc && wc[3]) : null;
  }
};
// Sukurti filmukai (pagal data-film): kadrai susiejami, kai blokas atsiranda puslapyje
const DS_REG = new Map();
let dsCQ = null;
// Filmukas prekei: { html, modes: { pamoka: [žingsnių raktai] } } arba null (lieka SVG scena)
function dsFilm(p, kind) {
  dsCQ ??= !!window.CSS?.supports?.("width:1cqw") && !!Element.prototype.animate;
  const c = dsCut(p.id);
  const f = dsCQ && c && DS_FILMS[kind] ? DS_FILMS[kind](p, c) : null;
  if (!f || !Object.keys(f.modes).length) return null;
  const id = String(++dsSeq);
  DS_REG.set(id, f.modes);
  if (DS_REG.size > 6) DS_REG.delete(DS_REG.keys().next().value);
  const m0 = Object.keys(f.modes)[0];
  const ico =
    '<svg class="dsIcoPause" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="3.6" height="14" rx="1.2"/><rect x="13.9" y="5" width="3.6" height="14" rx="1.2"/></svg><svg class="dsIcoPlay" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.6v12.8c0 .8.9 1.3 1.6.8l9.4-6.4c.6-.4.6-1.2 0-1.6L9.6 4.8C8.9 4.3 8 4.8 8 5.6z"/></svg>';
  const html = `<div class="dsc" data-film="${id}" data-sc="${esc(kind)}" data-m="${esc(m0)}" data-fx="">
<div class="dsCam" data-k="cam" aria-hidden="true"><i class="dsSet"></i>${f.html}</div>
<div class="dsHuds" aria-hidden="true">${f.hud || ""}</div>
<div class="dsTi" aria-hidden="true"><b></b><span></span></div>
<div class="dsBar" aria-hidden="true">${"<i><b></b></i>".repeat(f.modes[m0].length)}</div>
<button type="button" class="dsPlay" data-demo-play aria-label="${esc(t("demo.pause"))}" data-l-play="${esc(t("demo.play"))}" data-l-pause="${esc(t("demo.pause"))}">${ico}</button>
<i class="dsFade"></i>
</div>`;
  return { html, modes: Object.fromEntries(Object.entries(f.modes).map(([m, xs]) => [m, xs.map(x => x.k)])) };
}

// ── Grotuvas ──
const DS_ST = new WeakMap();
const dsKF = to => (Array.isArray(to) ? to : typeof to === "string" ? [{ transform: to }] : typeof to === "number" ? [{ opacity: to }] : [to]);
const dsLen = shot => Math.max(...shot.a.map(([, , d, at = 0, , n = 1]) => at + d * n)) + (shot.h ?? 650);
const dsRun = (st, shot, done) => {
  for (const [k, to, d, at = 0, ease = "io", n = 1] of shot.a)
    for (const el of st.el[k] || []) {
      const a = el.animate(dsKF(to), { duration: d, delay: at, iterations: n, easing: DS_EASE[ease] || ease, fill: "forwards" });
      if (done) a.finish();
      st.anims.push(a);
    }
};
const dsLive = st => st.vis && !st.paused;
// Sustabdyti / tęsti: tik tas animacijas, kurias sustabdė grotuvas (užbaigtos neperleidžiamos iš naujo)
function dsSync(st) {
  const run = dsLive(st);
  const all = [...st.anims, st.bar].filter(Boolean);
  if (!run) {
    all.forEach(a => {
      if (a.playState === "running") {
        a.pause();
        st.held.add(a);
      }
    });
    clearTimeout(st.tm);
  } else {
    st.held.forEach(a => a.playState === "paused" && a.play());
    st.held.clear();
    if (st.done) dsEnd(st);
  }
  const on = st.auto && !st.paused && !st.rm;
  st.box.classList.toggle("paused", !on);
  st.sc.classList.toggle("dsOff", !st.vis);
  const b = $("[data-demo-play]", st.sc);
  if (b) b.setAttribute("aria-label", b.getAttribute(on ? "data-l-pause" : "data-l-play"));
}
function dsReset(st) {
  clearTimeout(st.tm);
  st.anims.forEach(a => a.cancel());
  st.anims = [];
  st.held.clear();
  st.bar?.cancel();
  st.bar = null;
}
// Į kadrą i (0 - pirmas): ankstesni - užbaigti, šis - rodomas (jump - iškart pabaiga, be judesio)
function dsSeek(st, i, jump = st.rm) {
  dsReset(st);
  const shots = st.shots;
  for (let j = 0; j < i; j++) dsRun(st, shots[j], true);
  const shot = shots[i];
  st.i = i;
  st.done = false;
  st.sc.dataset.fx = (!jump && shot?.fx) || "";
  $$(".dsBar i", st.sc).forEach((s, j) => s.classList.toggle("done", j < i || (jump && j === i)));
  demoUI(st.box, i + 1, st.mode);
  if (!shot) return;
  dsRun(st, shot, jump);
  const ti = $(".dsTi", st.sc);
  $("b", ti).textContent = String(i + 1).padStart(2, "0");
  $("span", ti).textContent = t(`film.${shot.k}.t`);
  if (jump) {
    ti.style.opacity = "1";
    st.done = true;
    return;
  }
  ti.style.opacity = "";
  st.anims.push(ti.animate([{ opacity: 0, transform: dsT(-1.5, 0) }, { opacity: 1, transform: dsT(0, 0) }], { duration: 600, delay: 150, easing: DS_EASE.out, fill: "forwards" }));
  const seg = $$(".dsBar b", st.sc)[i];
  st.bar = seg.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: dsLen(shot), easing: "linear", fill: "forwards" });
  st.bar.onfinish = () => {
    if (st.i !== i || !st.box.isConnected) return;
    st.done = true;
    dsEnd(st);
  };
  dsSync(st);
}
// Kadras baigėsi: toliau kitas (rodant iš eilės), po paskutinio - šviesus perėjimas ir iš pradžių
function dsEnd(st) {
  clearTimeout(st.tm);
  if (!st.done || !st.auto || !dsLive(st) || st.rm) return;
  if (st.i + 1 < st.shots.length) return dsSeek(st, st.i + 1);
  st.tm = setTimeout(() => {
    if (!dsLive(st) || !st.box.isConnected) return;
    const f = $(".dsFade", st.sc);
    const a = f.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 520, easing: DS_EASE.io, fill: "forwards" });
    a.onfinish = () => {
      if (!st.box.isConnected) return;
      dsSeek(st, 0);
      f.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: DS_EASE.io, fill: "forwards" }).onfinish = () => f.getAnimations().forEach(x => x.cancel());
      a.cancel();
    };
  }, 1500);
}
// Žingsnio mygtukas: šis kadras parodomas ir sustojama (toliau - „Rodyti“ ar paspaudus sceną)
function dsChapter(box, step) {
  const st = DS_ST.get(box);
  if (!st) return;
  st.auto = false;
  st.paused = false;
  st.started = true;
  dsSeek(st, Math.max(0, Math.min(st.shots.length, step) - 1));
}
function dsMode(box, mode) {
  const st = DS_ST.get(box);
  if (!st || !st.films[mode]) return;
  dsReset(st);
  st.mode = mode;
  st.shots = st.films[mode];
  st.sc.dataset.m = mode;
  const bar = $(".dsBar", st.sc);
  if (bar.children.length !== st.shots.length) bar.innerHTML = "<i><b></b></i>".repeat(st.shots.length);
  st.auto = !st.rm;
  st.paused = false;
  st.started = true;
  if (st.rm) {
    dsSeek(st, -1, true);
    demoUI(box, 0, mode);
  } else dsSeek(st, 0);
}
function dsToggle(st) {
  if (st.rm) {
    st.started = true;
    return dsSeek(st, (st.i + 1) % st.shots.length, true);
  }
  if (st.auto && !st.paused && st.started) {
    st.paused = true;
    return dsSync(st);
  }
  st.auto = true;
  st.paused = false;
  if (!st.started || st.i < 0) {
    st.started = true;
    return dsSeek(st, 0);
  }
  dsSync(st);
}
function dsBind(box) {
  const sc = $(".dsc", box);
  const films = DS_REG.get(sc?.dataset.film || "");
  if (!sc || !films) return;
  const mode = sc.dataset.m;
  const st = { box, sc, films, mode, shots: films[mode], el: {}, anims: [], held: new Set(), bar: null, i: -1, auto: true, paused: false, vis: false, rm: reduceMotion(), started: false, done: false, tm: 0 };
  $$("[data-k]", sc).forEach(e => (st.el[e.dataset.k] ||= []).push(e));
  DS_ST.set(box, st);
  if (st.rm) {
    box.classList.add("still");
    st.vis = true;
    dsSync(st);
  }
  demoObs = new IntersectionObserver(
    es => {
      const vis = es.some(e => e.isIntersecting);
      if (vis === st.vis) return;
      st.vis = vis;
      if (vis && !st.started && !st.rm) {
        st.started = true;
        return dsSeek(st, 0);
      }
      dsSync(st);
    },
    { threshold: 0.35 }
  );
  demoObs.observe(sc);
  // Braukimas - kitas / ankstesnis žingsnis
  let x0 = null;
  sc.addEventListener("pointerdown", e => (x0 = e.clientX), { passive: true });
  sc.addEventListener("pointerup", e => {
    if (x0 == null) return;
    const dx = e.clientX - x0;
    x0 = null;
    if (Math.abs(dx) < 36) return;
    sc.dataset.swiped = "1";
    const n = st.shots.length;
    dsChapter(box, dx < 0 ? (st.i + 1 >= n ? 1 : st.i + 2) : Math.max(1, st.i));
  });
}
document.addEventListener("click", e => {
  const el = e.target instanceof Element ? e.target : null;
  const sc = el?.closest(".dsc");
  if (!sc) return;
  const st = DS_ST.get(sc.closest("[data-demo]"));
  if (!st) return;
  if (sc.dataset.swiped) return delete sc.dataset.swiped;
  dsToggle(st);
});
