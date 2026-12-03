// v63: nuotraukų kopijų surinkimas (tools/img-build.mjs) be interneto: vietinis serveris vietoj Supabase Storage,
// repozitorijos failas (img/purskikliai/…), permatomas PNG, nepasiekiamas adresas (lieka images.json įrašas), talpykla,
// nereikalingų kopijų šalinimas. Be sharp (neįdiegtas) - praleidžiama.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { buildImages, pruneImages, imageSources, WIDTHS } from "./img-build.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "src", "public");
let fails = 0;
const check = (ok, name) => {
  console.log(`${ok ? "✓" : "✗"} ${name}`);
  if (!ok) fails++;
};
let sharp;
try {
  sharp = (await import("sharp")).default;
} catch {
  console.log("- nuotraukos (v63): sharp neįdiegtas (npm install) - praleidžiama");
  process.exit(0);
}
console.log("- nuotraukos (v63) -");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vd-img-"));
const local = fs.readdirSync(path.join(publicDir, "img", "purskikliai")).find(f => f.endsWith(".jpg"));
const jpg = fs.readFileSync(path.join(publicDir, "img", "purskikliai", local));
// Permatomas PNG (buteliukas permatomame fone) ir didelė skaidrė (2400 px)
const png = await sharp({ create: { width: 900, height: 1200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: await sharp({ create: { width: 300, height: 700, channels: 4, background: { r: 30, g: 30, b: 30, alpha: 1 } } }).png().toBuffer(), left: 300, top: 300 }])
  .png()
  .toBuffer();
const wide = await sharp({ create: { width: 2400, height: 1000, channels: 3, background: { r: 200, g: 180, b: 160 } } }).jpeg({ quality: 90 }).toBuffer();
const files = { "/storage/v1/object/public/products/a/photo.jpg": jpg, "/storage/v1/object/public/products/a/alpha.png": png, "/storage/v1/object/public/products/pradzia/skaidres/wide.jpg": wide };
let hits = 0;
const server = http.createServer((req, res) => {
  const b = files[req.url];
  hits++;
  if (!b) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": req.url.endsWith(".png") ? "image/png" : "image/jpeg" }).end(b);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const prefix = `http://127.0.0.1:${server.address().port}/storage/v1/object/public/products/`;
const catalog = {
  products: [{ id: "x", images: [`${prefix}a/photo.jpg`, `img/purskikliai/${local}`, `${prefix}a/missing.jpg`] }],
  settings: { hero: { slides: [{ image: `${prefix}pradzia/skaidres/wide.jpg` }] }, tiles: [{ image: `${prefix}a/alpha.png` }] },
  notes: [{ image: "img/natos/vanile.webp" }]
};
check(imageSources(catalog, prefix).length === 5 && !imageSources(catalog, prefix).some(s => s.startsWith("img/natos/")), "šaltiniai: Supabase ir img/…, be natų bibliotekos");
const outDir = path.join(tmp, "site", "img", "o");
const cacheDir = path.join(tmp, "cache");
const committed = { "~a/missing.jpg": { k: "old000000000", w: 1000, h: 1000, v: [320, 640, 1000] } };
const opts = { catalog, prefix, publicDir, outDir, cacheDir, committed, concurrency: 2 };
const r1 = await buildImages(opts);
const e = r1.imgs["~a/photo.jpg"];
const meta = await sharp(jpg).metadata();
check(!!e && e.w === meta.width && e.h === meta.height && e.v.length > 2 && e.v.every((x, i) => i === 0 || x > e.v[i - 1]) && e.v[e.v.length - 1] === Math.min(meta.width, WIDTHS[WIDTHS.length - 1]), `kopijų pločiai: ${e?.v.join(", ")}`);
const ok = e && e.v.every(x => fs.existsSync(path.join(outDir, `${e.k}-${x}.webp`)));
check(ok, "visos kopijos - site/img/o/<raktas>-<plotis>.webp");
const m640 = e && (await sharp(path.join(outDir, `${e.k}-640.webp`)).metadata());
check(m640?.format === "webp" && m640.width === 640, "kopija - WebP, tikslus plotis");
// v64: ir AVIF kiekvienam pločiui - mažesnis už WebP, tas pats plotis
const a640 = e && (await sharp(path.join(outDir, `${e.k}-640.avif`)).metadata());
const avifAll = e && e.a === 1 && e.v.every(x => fs.existsSync(path.join(outDir, `${e.k}-${x}.avif`)));
const avKB = e && fs.statSync(path.join(outDir, `${e.k}-640.avif`)).size;
const wpKB = e && fs.statSync(path.join(outDir, `${e.k}-640.webp`)).size;
check(avifAll && a640?.format === "heif" && a640.width === 640 && avKB < wpKB, `v64: AVIF kopijos visais pločiais (640 px: AVIF ${Math.round(avKB / 1024)} KB, WebP ${Math.round(wpKB / 1024)} KB)`);
const smallest = e && fs.statSync(path.join(outDir, `${e.k}-${e.v[0]}.webp`)).size;
check(smallest < jpg.length / 5, `mažiausia kopija ${Math.round(smallest / 1024)} KB (originalas ${Math.round(jpg.length / 1024)} KB)`);
check(Array.isArray(e?.c) && /^#[0-9a-f]{6}$/.test(e.c[0]) && Array.isArray(e?.b) && e.b.length === 5, "krašto spalvos (c) ir kompozicijos ribos (b) - kaip optimize-images.py");
check(!!r1.imgs[`img/purskikliai/${local}`] && r1.imgs[`img/purskikliai/${local}`].k !== e.k, "repozitorijos nuotrauka - sava kopija (raktas pagal turinį)");
const a = r1.imgs["~a/alpha.png"];
const am = a && (await sharp(path.join(outDir, `${a.k}-${a.v[a.v.length - 1]}.webp`)).metadata());
const aam = a && (await sharp(path.join(outDir, `${a.k}-${a.v[a.v.length - 1]}.avif`)).metadata());
check(!!am?.hasAlpha && !!aam?.hasAlpha && a.b && a.b[0] > 0.2 && a.b[1] < 0.9, "permatomas fonas išlieka (WebP ir AVIF su alfa), ribos randamos");
const w = r1.imgs["~pradzia/skaidres/wide.jpg"];
check(w && w.v.includes(2048) && w.v[w.v.length - 1] === 2400 && !w.v.some(x => x > 2400), "didelė skaidrė - ir 2048 / 2400 px (ryškiai kompiuterio ekrane), ne didesnė už originalą");
check(r1.imgs["~a/missing.jpg"] === committed["~a/missing.jpg"] && r1.fails.length === 1, "nepasiekiama nuotrauka - lieka images.json įrašas");
check(Object.keys(r1.imgs).join() === Object.keys(r1.imgs).sort().join(), "sąrašas surikiuotas (tas pats turinys - tas pats data.<maiša>.js)");
// Antras surinkimas - iš talpyklos, be siuntimo
hits = 0;
fs.rmSync(path.join(tmp, "site"), { recursive: true, force: true });
const r2 = await buildImages(opts);
check(hits === 1 && /iš talpyklos 4/.test(r2.log) && JSON.stringify(r2.imgs) === JSON.stringify(r1.imgs) && fs.existsSync(path.join(outDir, `${e.k}-640.webp`)), `antras surinkimas - iš talpyklos (${r2.log})`);
// Senos kopijos (src/public/img/o), kurių nebereikia - pašalinamos
fs.writeFileSync(path.join(outDir, "senas0000000-640.webp"), "x");
const removed = pruneImages(outDir, r2.used);
check(removed === 1 && !fs.existsSync(path.join(outDir, "senas0000000-640.webp")) && fs.existsSync(path.join(outDir, `${e.k}-640.webp`)), "nereikalingos kopijos pašalinamos, reikalingos lieka");
server.close();
fs.rmSync(tmp, { recursive: true, force: true });
if (fails) {
  console.error(`\n${fails} nuotraukų testas(-ai) nepavyko`);
  process.exit(1);
}
console.log("Nuotraukų testai praėjo");
