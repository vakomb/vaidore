// v63 (greitis): lengvos nuotraukų kopijos SURINKIMO metu (Vercel), be rankinio žingsnio. Kiekvienai katalogo ir
// nustatymų nuotraukai (prekės, originalai „Įkvėpti …“, pradžios skaidrės ir plytelės, img/purskikliai/…) - WebP kopijos
// keliais pločiais (WIDTHS, ne didesnės už originalą), kokybė Q → site/img/o/<raktas>-<plotis>.webp ir sąrašo įrašas
// { k, w, h, v, c, b } - tas pats formatas kaip src/data/images.json (36-img.js, tools/optimize-images.py):
//   v - pločiai, c - kairio ir dešinio krašto spalva (stati skaidrė kompiuteryje), b - kompozicijos ribos plytelėms.
// Įkelta administravime nuotrauka kopijas gauna per kitą surinkimą (ir „Atnaujinti svetainę“) - nebereikia paleisti
// optimize-images.py. Sugeneruotos kopijos laikomos talpykloje (node_modules/.cache/vaidore-img - Vercel ją atkuria
// kiekvienam surinkimui), todėl kiekviena nuotrauka apdorojama tik vieną kartą.
// Be sharp (GitHub Pages, testai) ar nepavykus parsiųsti - lieka src/data/images.json įrašas (jei yra) arba originalas.
// Raktas - sha1(IMG_VER | adresas) (Supabase failų vardai unikalūs) arba sha1(IMG_VER | turinio sha1) repozitorijos
// failams; pakeitus pločius ar kokybę - naujas IMG_VER, nauji vardai (img/o talpinama metams - immutable).
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

export const WIDTHS = [160, 320, 480, 640, 800, 960, 1280, 1600, 2048, 2560];
export const Q = 78;
// v64: ir AVIF kiekvienam pločiui (tos pačios kokybės ~20 % mažesnis už WebP - SSIM palyginimas; effort 3 - surinkimas
// ~4 kartus greitesnis nei numatytas 4, dydis beveik tas pats). Įraše a: 1 - programėlė (36-img.js) ir preload jį naudoja,
// jei naršyklė rodo AVIF; kitaip - WebP
export const AQ = 58;
const IMG_VER = `v64:${WIDTHS.join(",")}:q${Q}:a${AQ}`;
// Kaip TILE_FRAME (07-home.js) ir optimize-images.py
const INK = 236;
const WHITE = 244;
const ROW_MIN = 0.012;
const COL_MIN = 0.012;
const SKIP_LOCAL = /^img\/(natos|flags|o|kvapai|meginukas)\b/;

const sha1 = s => createHash("sha1").update(s).digest("hex");

// Visos nuotraukos kataloge (prekės, kvapai, nustatymai - skaidrės, plytelės, kolekcijos): Supabase „products“ aplankas
// ir repozitorijos img/… (be natų, vėliavų, jau paruoštų kopijų)
export function imageSources(catalog, prefix) {
  const s = JSON.stringify(catalog);
  const esc = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const found = new Set(s.match(new RegExp(`${esc}[^"\\\\\\s?#]+\\.(?:jpe?g|png|webp)`, "gi")) || []);
  for (const m of s.matchAll(/"(img\/[\w./-]+\.(?:jpe?g|png|webp))"/gi)) if (!SKIP_LOCAL.test(m[1])) found.add(m[1]);
  return [...found].sort();
}

// Kompozicijos ribos baltame / permatomame fone (kaip tileBox, 07-home.js) - RGBA 160 px pločio
function tileBox(d, W, H) {
  const white = (x, y) => {
    const i = (y * W + x) * 4;
    return d[i + 3] < 16 || (d[i] > WHITE && d[i + 1] > WHITE && d[i + 2] > WHITE);
  };
  if (![[1, 1], [W - 2, 1], [1, H >> 1], [W - 2, H >> 1]].every(([x, y]) => white(x, y))) return null;
  const rows = new Uint32Array(H);
  const cols = new Uint32Array(W);
  let n = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (d[i + 3] >= 16 && (d[i] < INK || d[i + 1] < INK || d[i + 2] < INK)) {
        rows[y]++;
        cols[x]++;
        n++;
      }
    }
  if (n < W) return null;
  const rMin = Math.max(1, W * ROW_MIN);
  const cMin = Math.max(1, H * COL_MIN);
  let t = 0;
  while (t < H && rows[t] < rMin) t++;
  let b = H - 1;
  while (b > t && rows[b] < rMin) b--;
  let l = 0;
  while (l < W && cols[l] < cMin) l++;
  let r = W - 1;
  while (r > l && cols[r] < cMin) r--;
  if (t >= b || l >= r) return null;
  const f = v => Math.round(v * 1e4) / 1e4;
  return [f(t / H), f((b + 1) / H), f(l / W), f((r + 1) / W), (b + 1) / H > 0.985 ? 1 : 0];
}

// Kairio ir dešinio krašto (po 3 %) vidutinė spalva
function edgeColors(d, W, H, ch) {
  const avg = xs => {
    const s = [0, 0, 0];
    let n = 0;
    for (let y = 0; y < H; y++)
      for (const x of xs) {
        const i = (y * W + x) * ch;
        s[0] += d[i];
        s[1] += d[i + 1];
        s[2] += d[i + 2];
        n++;
      }
    return `#${s.map(v => Math.round(v / n).toString(16).padStart(2, "0")).join("")}`;
  };
  return [avg([0, 1, 2]), avg([W - 3, W - 2, W - 1])];
}

// Kopijos failai vienam pločiui: WebP visada, AVIF - jei įraše a
const fileNames = (e, x) => (e.a ? [`${e.k}-${x}.webp`, `${e.k}-${x}.avif`] : [`${e.k}-${x}.webp`]);

async function load(src, publicDir) {
  if (!/^https?:/.test(src)) return fs.readFileSync(path.join(publicDir, src));
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(src, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (k >= 1 || /HTTP 4/.test(e.message)) throw e;
    }
  }
}

async function makeEntry(sharp, src, raw, key, cacheDir) {
  // Pasukimas pagal EXIF, spalvos - sRGB (kaip rodo naršyklė); viena kartą į neapdorotus taškus, iš jų - visi pločiai
  const { data, info } = await sharp(raw, { failOn: "none" }).rotate().raw().toBuffer({ resolveWithObject: true });
  let { width: w, height: h, channels: ch } = info;
  let px = data;
  if (ch === 4) {
    let min = 255;
    for (let i = 3; i < px.length && min >= 250; i += 4) if (px[i] < min) min = px[i];
    if (min >= 250) {
      // Permatomumo iš tikrųjų nėra - be alfa kanalo (mažesnis failas)
      const rgb = Buffer.alloc(w * h * 3);
      for (let i = 0, j = 0; i < px.length; i += 4, j += 3) {
        rgb[j] = px[i];
        rgb[j + 1] = px[i + 1];
        rgb[j + 2] = px[i + 2];
      }
      px = rgb;
      ch = 3;
    }
  }
  const img = () => sharp(px, { raw: { width: w, height: h, channels: ch } });
  const widths = [...new Set([...WIDTHS.filter(x => x < w), Math.min(w, WIDTHS[WIDTHS.length - 1])])].sort((a, b) => a - b);
  let bytes = 0;
  let avif = 0;
  for (const x of widths) {
    const p = img();
    const sized = x === w ? p : p.resize(x, Math.max(1, Math.round((h * x) / w)), { kernel: "lanczos3" });
    const out = await sized.clone().webp({ quality: Q, alphaQuality: 90, effort: 5, smartSubsample: true }).toBuffer();
    bytes += out.length;
    fs.writeFileSync(path.join(cacheDir, `${key}-${x}.webp`), out);
    const av = await sized.avif({ quality: AQ, effort: 3 }).toBuffer();
    avif += av.length;
    fs.writeFileSync(path.join(cacheDir, `${key}-${x}.avif`), av);
  }
  const e = { k: key, w, h, v: widths, a: 1 };
  {
    const { data: d, info: i } = await img().resize(100, 100, { fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
    e.c = edgeColors(d, i.width, i.height, i.channels);
  }
  {
    const W = 160;
    const H = Math.max(1, Math.round((W * h) / w));
    const { data: d } = await img().ensureAlpha().resize(W, H, { fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
    const b = tileBox(d, W, H);
    if (b) e.b = b;
  }
  fs.writeFileSync(path.join(cacheDir, `${key}.json`), JSON.stringify(e));
  return { e, bytes, avif };
}

// catalog - surinkimo katalogas; committed - src/data/images.json; outDir - site/img/o. Grąžina { imgs, used, log }:
// imgs - dabartinio katalogo nuotraukos (sugeneruotos arba, nepavykus, iš images.json), used - reikalingi img/o failai
// (kiti - nebereikalingi, pruneImages)
export async function buildImages({ catalog, prefix, publicDir, outDir, committed = {}, cacheDir, concurrency = 3, remote = true }) {
  let sharp;
  try {
    sharp = (await import("sharp")).default;
  } catch {
    return { imgs: committed, used: null, log: "nuotraukos: sharp neįdiegtas - naudojamas src/data/images.json" };
  }
  sharp.cache(false);
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  const short = src => (src.startsWith(prefix) ? `~${src.slice(prefix.length)}` : src);
  const srcs = imageSources(catalog, prefix).filter(s => remote || !/^https?:/.test(s));
  // Tik dabartinio katalogo nuotraukos: sugeneruotos arba (nepavykus) images.json įrašas
  const imgs = {};
  const stat = { made: 0, cached: 0, failed: 0, bytes: 0, avif: 0, made_bytes: 0 };
  const fails = [];
  let next = 0;
  const one = async src => {
    let raw = null;
    let key;
    if (/^https?:/.test(src)) key = sha1(`${IMG_VER}|${src}`).slice(0, 12);
    else {
      raw = fs.readFileSync(path.join(publicDir, src));
      key = sha1(`${IMG_VER}|${sha1(raw)}`).slice(0, 12);
    }
    const cj = path.join(cacheDir, `${key}.json`);
    let e = null;
    if (fs.existsSync(cj)) {
      try {
        e = JSON.parse(fs.readFileSync(cj, "utf8"));
        if (!e.v.every(x => fileNames(e, x).every(f => fs.existsSync(path.join(cacheDir, f))))) e = null;
      } catch {
        e = null;
      }
    }
    if (e) stat.cached++;
    else {
      raw ||= await load(src, publicDir);
      const r = await makeEntry(sharp, src, raw, key, cacheDir);
      e = r.e;
      stat.made++;
      stat.made_bytes += r.bytes;
    }
    for (const x of e.v)
      for (const f of fileNames(e, x)) {
        fs.copyFileSync(path.join(cacheDir, f), path.join(outDir, f));
        stat[f.endsWith(".avif") ? "avif" : "bytes"] += fs.statSync(path.join(outDir, f)).size;
      }
    imgs[short(src)] = e;
  };
  const worker = async () => {
    while (next < srcs.length) {
      const src = srcs[next++];
      try {
        await one(src);
      } catch (err) {
        stat.failed++;
        fails.push(`${short(src)}: ${err.message}`);
        if (committed[short(src)]) imgs[short(src)] = committed[short(src)];
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));
  // Pastovi tvarka - tas pats turinys duoda tą patį assets/data.<maiša>.js (naršyklės talpykla nenusimeta be reikalo)
  const sorted = Object.fromEntries(Object.keys(imgs).sort().map(k => [k, imgs[k]]));
  const used = new Set(Object.values(sorted).flatMap(e => e.v.flatMap(x => fileNames(e, x))));
  const log = `nuotraukos: ${srcs.length} (naujai paruošta ${stat.made}, iš talpyklos ${stat.cached}${stat.failed ? `, nepavyko ${stat.failed} - originalas / images.json` : ""}), WebP kopijos ${Math.round(stat.bytes / 1024)} KB, AVIF ${Math.round(stat.avif / 1024)} KB`;
  return { imgs: sorted, used, log, fails };
}

// Nebereikalingos kopijos (senos images.json kopijos, kurias pakeitė naujos) - pašalinamos iš site/img/o
export function pruneImages(outDir, used) {
  if (!used || !fs.existsSync(outDir)) return 0;
  let n = 0;
  for (const f of fs.readdirSync(outDir))
    if (/\.(webp|avif)$/.test(f) && !used.has(f)) {
      fs.rmSync(path.join(outDir, f));
      n++;
    }
  return n;
}
