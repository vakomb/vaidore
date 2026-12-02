// 38 - v52: pamokos „Kaip naudoti“ su tikromis prekėmis. Iškarpos iš prekių nuotraukų (tools/make-demo.py →
// window.VAIDORE_DEMO = { "<prekės id>": [adresas, plotis, aukštis] }) sudedamos į studijos sceną (.dsc), efektai -
// CSS (liepsna, švytėjimas, migla, lašai, kvapo bangos, užuolaida, veidrodėlis). Judinama tik transform / opacity,
// scenai nesimatant ekrane - animacijos sustabdomos (.dsOff). Kiekvienas prekės puslapis rodo SAVO buteliuką, o
// pora pamokai (aliejus ↔ elektrinis difuzorius, vaškas ↔ aromalempa) - to paties kvapo arba populiariausia su iškarpa.
// Nėra iškarpos - sena SVG scena (30-demo.js). Būsenos - CSS pagal .dsc[data-s] (žingsnis) ir [data-m] (pamoka).
const DS_AR = 0.9; // scenos aukštis / plotis (16-demo.css: aspect-ratio 10 / 9)
let DS_CUTS = null;
const dsCut = id => (DS_CUTS ||= window.VAIDORE_DEMO || {})[id] || null;
const dsN = v => +v.toFixed(2);
// Iškarpos vieta scenoje: x - vidurys (% pločio), b - apačia, h - aukštis (% aukščio)
function dsBox(c, x, b, h) {
  const w = (h * DS_AR * c[1]) / c[2];
  return { l: x - w / 2, t: b - h, w, h, x, b, X: f => x - w / 2 + w * f, Y: f => b - h + h * f };
}
const dsPos = (l, t, w, h) => `left:${dsN(l)}%;top:${dsN(t)}%;width:${dsN(w)}%${h == null ? "" : `;height:${dsN(h)}%`}`;
const dsImg = (c, bx, cls = "", clip = "") =>
  `<img class="dsImg${cls ? ` ${cls}` : ""}" src="${esc(c[0])}" alt="" draggable="false" loading="lazy" decoding="async" style="${dsPos(bx.l, bx.t, bx.w, bx.h)}${clip ? `;clip-path:inset(${clip})` : ""}">`;
// Viso scenos dydžio sluoksnis: jo transform (%, sukimo taškas) - scenos koordinatėmis
const dsLay = (cls, inner, o, st = "") => `<div class="dsL ${cls}" style="${o ? `transform-origin:${dsN(o[0])}% ${dsN(o[1])}%;` : ""}${st}">${inner}</div>`;
// Taške (x; y) pritvirtintas efektas, plotis w (% scenos pločio); dydį ir atramos tašką nustato CSS klasė
const dsAt = (cls, x, y, w, inner = "", st = "") => `<i class="${cls}" style="left:${dsN(x)}%;top:${dsN(y)}%;--w:${dsN(w)}${st}">${inner}</i>`;
const dsShadow = (bx, k = 1, cls = "") => `<i class="dsSh${cls ? ` ${cls}` : ""}" style="${dsPos(bx.x - bx.w * 0.5 * k, bx.b - 2.4, bx.w * k, 4.8)}"></i>`;
const dsFlame = (x, y, w, cls = "") => dsAt(`dsFlame${cls ? ` ${cls}` : ""}`, x, y, w, "<b></b>");
const dsGlow = (x, y, w, cls = "") => dsAt(`dsGlow${cls ? ` ${cls}` : ""}`, x, y, w);
const dsWaves = (x, y, w, cls = "") =>
  dsAt(`dsWv${cls ? ` ${cls}` : ""}`, x, y, w, '<svg viewBox="0 0 40 60" aria-hidden="true"><path d="M9 56c-5-7 5-12 0-19s5-12 0-19"/><path d="M20 52c-5-7 5-12 0-19s5-12 0-19"/><path d="M31 56c-5-7 5-12 0-19s5-12 0-19"/></svg>');
// Debesėlių sklaida: --dx (kylanti migla), --dy (purškiklio kūgis)
const DS_DX = [-6, 5, -3, 7, -5, 3, -7, 6, -2, 4, -4, 2];
const DS_DY = [-26, 22, -12, 8, -30, 16, 0, -20, 28, -6, 12, -16];
const dsPuffs = (cls, x, y, w, n, st = "") =>
  dsAt(cls, x, y, w, Array.from({ length: n }, (_, i) => `<b style="--i:${i};--dx:${DS_DX[i % 12]}%;--dy:${DS_DY[i % 12]}%"></b>`).join(""), st);
const dsDrops = (x, y, w, cls = "") => dsAt(`dsDrops${cls ? ` ${cls}` : ""}`, x, y, w, '<b style="--i:0"></b><b style="--i:1"></b><b style="--i:2"></b>');
const DS_ICO = {
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 5.6v1.2M18.4 12h-1.2M12 18.4v-1.2M5.6 12h1.2"/><path class="dsHand" d="M12 12V7.4"/><path class="dsHand2" d="M12 12h3.4"/></svg>',
  flip: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 0 1-12.2 4.7"/><path d="M5 12a7 7 0 0 1 12.2-4.7"/><path d="M17.6 3.6v3.8h-3.8M6.4 20.4v-3.8h3.8"/></svg>'
};
const dsBadge = k => `<i class="dsBadge dsB-${k}">${DS_ICO[k]}</i>`;
// Pora pamokai: to paties kvapo, kitaip - populiariausia (rank) su iškarpa
function demoPartner(p, type) {
  const xs = PRODUCTS.filter(x => typeOf(x) === type && dsCut(x.id)).sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
  return xs.find(x => p.scent && x.scent === p.scent) || xs[0] || null;
}
const dsLiq = (p, f = "#d9b47c") => p?.look?.liquid || f;

// Automobilio kvapas (4 žingsniai): 1 - atsukamas kamštelis, iššoka plastikinis kamštukas; 2 - užsukama ir apverčiama
// 2-3 s (laikrodis); 3 - automobilio salone kabo ant veidrodėlio ir sūpuojasi; 4 - trumpam apverčiamas vėl
function dsCar(p, c) {
  const bx = dsBox(c, 50, 88, 66);
  const neck = bx.Y(0.57);
  const cord = [bx.X(0.62), bx.Y(0.02)];
  const cap = dsLay("dsCapL", dsImg(c, bx, "", "0 0 43% 0"), [bx.x, neck]);
  const turn = dsLay("dsTurn", `${dsImg(c, bx, "", "56.5% 0 0 0")}${dsAt("dsPlug", bx.x, neck + 0.4, 7)}${cap}`, [bx.x, bx.Y(0.5)]);
  return `<i class="dsCarBg"></i><i class="dsMirror"></i>${dsShadow(bx, 0.95)}
${dsLay("dsHang", turn, cord, `--hy:${dsN(16.8 - cord[1])}%`)}
${dsWaves(24, 70, 15)}${dsWaves(76, 66, 15, "dsWv2")}${dsBadge("clock")}${dsBadge("flip")}`;
}
// Aromatinis aliejus + elektrinis difuzorius (3 žingsniai): 1 - nuimamas dangtelis, įpilama vandens; 2 - aliejus
// pasvyra virš angos, krenta lašai; 3 - įjungiama: ekranėlis šviečia, kyla migla, kambarys prigęsta
function dsMist(d, o, oil) {
  const dx = dsBox(d, 36, 88, 54);
  const ox = dsBox(o, 78, 88, 38);
  const open = dx.Y(0.09);
  const neck = ox.Y(0.3);
  return `<i class="dsDim"></i>${dsShadow(dx, 0.92)}${dsShadow(ox, 0.9, "dsShOil")}
${dsImg(d, dx, "", "8.6% 0 0 0")}${dsAt("dsLed", dx.X(0.47), dx.Y(0.745), 13)}
${dsLay("dsLid", dsImg(d, dx, "", "0 0 91% 0"), [dx.x, dx.Y(0.045)])}
<i class="dsStream" style="left:${dsN(dx.x)}%;height:${dsN(open + 0.6)}%"><b></b></i>${dsAt("dsRipple", dx.x, open, 12)}
${dsDrops(dx.x, open - 9.6, 2.4)}
${dsLay("dsOilCap", dsImg(o, ox, "", "0 0 69% 0"), null, `--tx:${dsN(dx.X(1) + 7 - ox.x)}%;--ty:${dsN(88 - ox.Y(0.31))}%`)}
${dsLay("dsOilL", dsImg(o, ox, "", "30% 0 0 0"), [ox.x, neck], `--tx:${dsN(dx.x - ox.x)}%;--ty:${dsN(open - 9.4 - neck)}%`)}
${dsPuffs("dsMist", dx.x, dx.t + 1, 30, 10)}${dsWaves(14, 52, 13)}${dsWaves(62, 30, 13, "dsWv2")}`;
}
// Difuzorius su lazdelėmis (3 žingsniai): 1 - lazdelės ištraukiamos, iššoka kamštelis; 2 - lazdelės įmerkiamos,
// kyla kvapas; 3 - lazdelės pakeliamos, apverčiamos ir vėl įmerkiamos (rodyklės)
function dsReed(p, c) {
  const bx = dsBox(c, 58, 88, 76);
  const neck = bx.Y(0.585);
  const cx = bx.X(0.524);
  return `${dsShadow(bx, 0.88)}${dsImg(c, bx, "", "59.5% 0 0 0")}${dsAt("dsPlug dsPlugR", cx, neck + 0.2, 6)}
${dsLay("dsReeds", dsLay("dsReedSpin", dsImg(c, bx, "", "0 0 40.5% 0"), [cx, bx.Y(0.3)]), [cx, neck])}
${dsWaves(cx - 17, bx.t + 22, 12)}${dsWaves(cx + 17, bx.t + 19, 12, "dsWv2")}${dsBadge("flip")}`;
}
// Namų purškiklis (3 žingsniai): 1 - purškiama į orą (migla iš purkštuko); 2 - užuolaida, atstumas 30 cm, migla ant
// audinio; 3 - kvapas pasklinda po kambarį (laikrodis)
function dsSpray(p, c) {
  const bx = dsBox(c, 72, 88, 72);
  const nz = [bx.X(0.16), bx.Y(0.05)];
  return `<i class="dsCurtain"><b></b></i>${dsShadow(bx, 0.8)}
${dsLay("dsSprayL", dsImg(c, bx), [bx.X(0.57), bx.b])}
${dsPuffs("dsSpr", nz[0], nz[1], 30, 12)}${dsPuffs("dsSpr dsSpr2", nz[0], nz[1], nz[0] - 26, 12)}
<i class="dsMeasure" style="left:30%;width:${dsN(nz[0] - 32)}%;top:${dsN(nz[1] - 7)}%"><span>${esc(nb("30 cm"))}</span></i>
${dsWaves(20, 56, 13)}${dsWaves(46, 40, 13, "dsWv2")}${dsWaves(bx.x - 2, bx.t - 1, 12, "dsWv3")}${dsBadge("clock")}`;
}
// Kvapni žvakė (3 žingsniai): 1 - dega, ištirpsta visas paviršius; 2 - užgesinta, žirklės patrumpina dagtį (dūmelis);
// 3 - dega su laikrodžiu (iki 4 val.)
function dsCandle(p, c) {
  const bx = dsBox(c, 50, 88, 60);
  const wick = [bx.X(0.495), bx.Y(0.052)];
  const sc = `<svg viewBox="0 0 100 44" aria-hidden="true"><g class="dsBladeA"><path d="M58 22 4 17.2c-2-.2-2 2.6 0 2.8z"/><circle cx="78" cy="10" r="8.6"/><path d="M58 22 71 14.6"/></g><g class="dsBladeB"><path d="M58 22 4 26.8c-2 .2-2-2.6 0-2.8z"/><circle cx="78" cy="34" r="8.6"/><path d="M58 22 71 29.4"/></g><circle class="dsPivot" cx="58" cy="22" r="2.4"/></svg>`;
  return `<i class="dsDim"></i>${dsGlow(wick[0], wick[1] - 2, 62)}${dsShadow(bx, 0.92)}${dsImg(c, bx)}
<i class="dsPool" style="${dsPos(bx.X(0.15), bx.Y(0.112), bx.w * 0.7, bx.h * 0.05)};--c:#e8d3ad"></i>${dsImg(c, bx, "dsWick", "4.6% 41.6% 84.6% 40.6%")}
${dsFlame(wick[0], wick[1] + 0.5, 5.2)}${dsAt("dsSmoke", wick[0], wick[1], 9, '<svg viewBox="0 0 20 60" aria-hidden="true"><path d="M10 58c-6-7 6-12 0-19s6-12 0-19-5-10 0-17"/></svg>')}
${dsAt("dsScis", wick[0] + 1.6, wick[1] - 3.4, 30, sc)}${dsBadge("clock")}${dsWaves(wick[0] - 17, wick[1] - 6, 12)}${dsWaves(wick[0] + 17, wick[1] - 8, 12, "dsWv2")}`;
}
// Aromalempa + kaitinamas vaškas arba aliejus (3 žingsniai): vaškas - kubelis iš pakuotės į dubenėlį → arbatinė žvakutė
// → kubelis ištirpsta, kyla kvapas; aliejus (aromalempos puslapyje) - vanduo ir lašai → žvakutė → kvapas
function dsBurner(m, w, wp, o) {
  const mx = dsBox(m, 40, 88, 56);
  const bowl = [mx.X(0.51), mx.Y(0.06)];
  const pool = dsPos(mx.X(0.22), mx.Y(0.028), mx.w * 0.58, mx.h * 0.055);
  const tea = [mx.X(0.452), mx.Y(0.785)];
  let wax = "";
  if (w) {
    const wx = dsBox(w, 83, 88, 30);
    const cube = [wx.X(0.255), wx.Y(0.155)];
    wax = `<div class="dsWaxL">${dsShadow(wx, 0.95)}${dsImg(w, wx)}<i class="dsPocket" style="${dsPos(wx.X(0.05), wx.Y(0.035), wx.w * 0.41, wx.h * 0.24)}"></i>
${dsLay("dsCube", dsImg(w, wx, "", "3% 53% 72% 4%"), cube, `--tx:${dsN(bowl[0] - cube[0])}%;--ty:${dsN(bowl[1] + 0.6 - cube[1])}%`)}</div>`;
  }
  let oil = "";
  if (o) {
    const ox = dsBox(o, 84, 88, 32);
    const neck = ox.Y(0.3);
    oil = `<div class="dsOilMode">${dsShadow(ox, 0.9, "dsShOil")}${dsLay("dsOilCap", dsImg(o, ox, "", "0 0 69% 0"), null, `--tx:${dsN(mx.X(0.86) + 6 - ox.x)}%;--ty:${dsN(88 - ox.Y(0.31))}%`)}
${dsLay("dsOilL", dsImg(o, ox, "", "30% 0 0 0"), [ox.x, neck], `--tx:${dsN(bowl[0] + 2 - ox.x)}%;--ty:${dsN(bowl[1] - 7.5 - neck)}%`)}${dsDrops(bowl[0] + 2, bowl[1] - 7.2, 2.2)}</div>`;
  }
  return `<i class="dsDim"></i>${dsGlow(tea[0], tea[1] - 6, 46, "dsGlowLow")}${dsShadow(mx, 0.86)}${dsImg(m, mx)}
<i class="dsPool dsMelt" style="${pool};--c:${esc((w && w[3]) || dsLiq(wp, "#e7c9a5"))}"></i><i class="dsPool dsWaterPool" style="${pool}"></i>
${dsAt("dsTea", tea[0], tea[1], 8.4, "<b></b>")}${dsFlame(tea[0], tea[1] - 2.6, 2.6, "dsFlameSm")}
${wax}${dsImg(m, mx, "dsFront", "8% 0 58% 0")}${oil}${dsWaves(bowl[0] - 9, bowl[1] - 2, 12)}${dsWaves(bowl[0] + 9, bowl[1] - 5, 12, "dsWv2")}`;
}
const DS_SCENES = {
  "automobiliu-kvapai": (p, c) => dsCar(p, c),
  difuzoriai: (p, c) => dsReed(p, c),
  purskikliai: (p, c) => dsSpray(p, c),
  zvakes: (p, c) => dsCandle(p, c),
  aliejai: (p, c) => {
    const d = demoPartner(p, "elektriniai-difuzoriai");
    return d ? dsMist(dsCut(d.id), c, p) : "";
  },
  "elektriniai-difuzoriai": (p, c) => {
    const o = demoPartner(p, "aliejai");
    return o ? dsMist(c, dsCut(o.id), o) : "";
  },
  vaskai: (p, c) => {
    const m = demoPartner(p, "aromalempos");
    return m ? dsBurner(dsCut(m.id), c, p, null) : "";
  },
  aromalempos: (p, c) => {
    const w = demoPartner(p, "vaskai");
    const o = demoPartner(p, "aliejai");
    return w ? dsBurner(c, dsCut(w.id), w, o && dsCut(o.id)) : "";
  }
};
// Scena su žingsnių juosta ir „Rodyti / Sustabdyti“; "" - nėra iškarpos (lieka SVG scena)
function demoRealHTML(p, kind, n, mode) {
  const c = dsCut(p.id);
  const art = c && DS_SCENES[kind] ? DS_SCENES[kind](p, c) : "";
  if (!art) return "";
  const ico = '<svg class="dsIcoPause" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="3.6" height="14" rx="1.2"/><rect x="13.9" y="5" width="3.6" height="14" rx="1.2"/></svg><svg class="dsIcoPlay" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.6v12.8c0 .8.9 1.3 1.6.8l9.4-6.4c.6-.4.6-1.2 0-1.6L9.6 4.8C8.9 4.3 8 4.8 8 5.6z"/></svg>';
  return `<div class="dsc" data-sc="${esc(kind)}" data-s="0" data-m="${esc(mode)}">
<div class="dsArt" aria-hidden="true">${art}</div>
<div class="dsBar" aria-hidden="true">${"<i><b></b></i>".repeat(n)}</div>
<button type="button" class="dsPlay" data-demo-play aria-label="${esc(t("demo.pause"))}" data-l-play="${esc(t("demo.play"))}" data-l-pause="${esc(t("demo.pause"))}">${ico}</button>
</div>`;
}
// Žingsnio rodymas scenoje: būsena, juosta (aktyvus žingsnis pildosi per --dsDur)
function dsMark(box, step, mode) {
  const sc = $(".dsc", box);
  if (!sc) return;
  sc.dataset.s = String(step);
  sc.dataset.m = mode;
  $$(".dsBar i", sc).forEach((b, i) => {
    b.classList.toggle("done", i < step - 1);
    b.classList.remove("on");
  });
  const cur = $$(".dsBar i", sc)[step - 1];
  if (cur) {
    void cur.offsetWidth; // iš naujo paleidžiama pildymo animacija
    cur.classList.add("on");
  }
}
// Automatinis rodymas: tik kai scena matoma (kitaip - sustabdyta, .dsOff); paspaudus žingsnį ar sceną - pauzė
const DS_DUR = 4200;
let dsTimer = 0;
function dsPlay(box, on) {
  box.classList.toggle("paused", !on);
  const b = $("[data-demo-play]", box);
  if (b) b.setAttribute("aria-label", b.getAttribute(on ? "data-l-pause" : "data-l-play"));
  clearTimeout(dsTimer);
  if (on) dsTick(box, true);
}
function dsTick(box, now) {
  clearTimeout(dsTimer);
  if (!box.isConnected || box.classList.contains("paused") || box.classList.contains("dsOff")) return;
  const n = Number(box.dataset.n) || 3;
  const s = Number(box.dataset.step) || 0;
  const go = () => {
    const next = s >= n ? 0 : s + 1;
    setDemo(box, next);
    dsTimer = setTimeout(() => dsTick(box), next === 0 ? 1100 : DS_DUR);
  };
  if (now && s > 0 && s < n) {
    setDemo(box, s); // grįžus į ekraną - dabartinis žingsnis iš naujo
    dsTimer = setTimeout(() => dsTick(box), DS_DUR);
  } else if (now) dsTimer = setTimeout(go, s ? 300 : 700);
  else go();
}
function dsBind(box) {
  box.style.setProperty("--dsDur", `${DS_DUR}ms`);
  box.classList.add("dsOff");
  if (reduceMotion() || !("IntersectionObserver" in window)) {
    box.classList.remove("dsOff");
    box.classList.add("paused", "still");
    const b = $("[data-demo-play]", box);
    if (b) b.hidden = true;
    return;
  }
  demoObs = new IntersectionObserver(
    es => {
      const vis = es.some(e => e.isIntersecting);
      box.classList.toggle("dsOff", !vis);
      if (vis) dsTick(box, true);
      else clearTimeout(dsTimer);
    },
    { threshold: 0.4 }
  );
  demoObs.observe($(".dsc", box));
  // Braukimas scenoje - kitas / ankstesnis žingsnis
  const sc = $(".dsc", box);
  let x0 = null;
  sc.addEventListener("pointerdown", e => (x0 = e.clientX), { passive: true });
  sc.addEventListener("pointerup", e => {
    if (x0 == null) return;
    const dx = e.clientX - x0;
    x0 = null;
    if (Math.abs(dx) < 36) return;
    sc.dataset.swiped = "1";
    const n = Number(box.dataset.n) || 3;
    const s = Number(box.dataset.step) || 0;
    dsPlay(box, false);
    setDemo(box, dx < 0 ? (s >= n ? 1 : s + 1) : Math.max(1, s - 1));
  });
}
document.addEventListener("click", e => {
  const el = e.target instanceof Element ? e.target : null;
  const sc = el?.closest(".dsc");
  if (!sc) return;
  const box = sc.closest("[data-demo]");
  if (el.closest("[data-demo-play]")) return dsPlay(box, box.classList.contains("paused"));
  if (sc.dataset.swiped) return delete sc.dataset.swiped;
  // Paspaudus sceną - kitas žingsnis
  const n = Number(box.dataset.n) || 3;
  const s = Number(box.dataset.step) || 0;
  dsPlay(box, false);
  setDemo(box, s >= n ? 1 : s + 1);
});
