// DPD Pickup paštomatai (v42h - Lietuva, v59 - Latvija ir Estija) iš viešų DPD puslapių su paštomatų lentelėmis
// (WordPress „supsystic“ lentelės; atskiro viešo API DPD neturi - myDPD paieška rodo tik artimiausius ir saugoma Cloudflare).
// Įrašas: [id, pavadinimas, adresas, miestas, šalis] - kaip data/dpd.json (programėlė - 18-delivery.js loadLockers).
// Lietuvos ir Estijos lentelėse yra DPD paštomato numeris (LT9xxxx, EE9xxxx), Latvijos - ne (id tuščias, raktas - pavadinimas
// ir adresas). Naudoja tools/build-site.mjs (dpd()), tikrina tools/test-dpd.mjs.

export const DPD_PAGES = {
  LT: "https://www.dpd.com/lt/en/dpd-parcel-lockers-2/find-parcel-locker/",
  // Latvių kalbos puslapis pilnesnis už anglų (naujausi paštomatai, pašto kodai)
  LV: "https://www.dpd.com/lv/lv/sanemsana/pickup-tikls/pickup-punktu-saraksts/",
  EE: "https://www.dpd.com/ee/en/receiving/parcel-lockers/"
};
// Mažiausiai tiek paštomatų turi rasti - kitaip puslapis pasikeitė ir sąrašas laikomas nepatikimu
export const DPD_MIN = { LT: 50, LV: 50, EE: 50 };

export const dpdText = s =>
  String(s || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&#8217;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/\s+/g, " ")
    .trim();

// Lentelės eilutės: <td> ir <th> (Latvijos lentelėse pavadinimas - <th scope="row">)
const cells = tr => [...tr.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/g)].map(m => dpdText(m[1]));
const rowsOf = body => body.split(/<tr\b/).slice(1).map(cells);
// Antraštinės eilutės (stulpelių pavadinimai) ir mobiliosios lentelių kopijos („Adrese | …“) - praleidžiamos
const HEAD = /^(nosaukums|name|adrese|adress|address|darba laiks|working hours|parcel locker name|pilsēta|city)$/i;

// Lietuva (v42h): kiekvienas miestas - atskira lentelė (didieji - pagal lentelės numerį, kiti - miestas pirmame stulpelyje)
function parseLt(html) {
  const CITY = { 6379: "Vilnius", 6431: "Kaunas", 6433: "Klaipėda", 6435: "Panevėžys", 6437: "Šiauliai" };
  const isAddr = s => /(LT-?\s?\d{3,5}|,\s*\d{5})\s*$/.test(s || "");
  const out = new Map();
  for (const part of html.split(/<table\b/).slice(1)) {
    const tid = (part.match(/^[^>]*id="supsystic-table-(\d+)-/) || [])[1];
    if (!tid) continue;
    for (let c of rowsOf(part.slice(0, part.indexOf("</table>")))) {
      const id = c[c.length - 1];
      if (!/^LT9\d{4}$/.test(id || "") || out.has(id)) continue;
      let city = CITY[tid];
      if (!city) {
        city = c[0];
        c = c.slice(1);
      }
      // stulpeliai „Kur rasti“ ir „Adresas“ lentelėse sukeisti - adresas atpažįstamas pagal pašto kodą
      const addr = isAddr(c[1]) || (!isAddr(c[2]) && /\d/.test(c[1] || "") && !/^Paštomat/i.test(c[1])) ? c[1] : c[2];
      if (!c[0] || !city || !addr) continue;
      out.set(id, [id, c[0], addr.replace(/\s*,\s*(LT|LV)-?\s?\d{3,5}\s*$|\s*,\s*\d{5}\s*$/, "").replace(/\s+,/g, ","), city, "LT"]);
    }
  }
  return [...out.values()];
}

// Latvija: išskleidžiamos dalys pagal miestą (<h3 class="collapsible-toggle">Aizkraukle</h3>), jose - lentelė
// „Nosaukums | Adrese | Darba laiks“ („Paku Skapis Maxima X Aizkraukle“, „Gaismas iela 22, LV-5101“). Numerio nėra.
function parseLv(html) {
  const out = new Map();
  let city = "";
  const re = /<h3\b[^>]*class="collapsible-toggle[^"]*"[^>]*>([\s\S]*?)<\/h3>|<table\b[^>]*id="supsystic-table-\d+-[^"]*"[^>]*>([\s\S]*?)<\/table>/g;
  for (const m of html.matchAll(re)) {
    if (m[1] != null) {
      city = dpdText(m[1]);
      continue;
    }
    for (const c of rowsOf(m[2])) {
      const [name, rawAddr] = c;
      // pirmoji lentelė - miestų išėmimo laikai (2 stulpeliai, be adreso)
      if (c.length < 3 || !name || !rawAddr || HEAD.test(name)) continue;
      const addr = rawAddr.replace(/\s*,?\s*LV-?\s?\d{4}\s*$/i, "").replace(/\s+,/g, ",").trim();
      const town = city.replace(/\s*\(.*\)\s*$/, "").trim();
      if (!addr || !town) continue;
      const key = `${name}|${addr}`.toLowerCase();
      if (!out.has(key)) out.set(key, ["", name, addr, town, "LV"]);
    }
  }
  return [...out.values()];
}

// Estija: viena lentelė „Pavadinimas | Ištuštinimas | Adresas | Vieta | ID“; adresas laisvos formos
// („Pärnu mnt 13, Abja-Paluoja, 69403 Viljandimaa“, „J.Vilmsi 47, Tallinn 10115“, „Haaslava, 62107, Tartumaa“) -
// pašto kodas ir apskritis (maakond) / valsčius (vald) atmetami, miestas - paskutinė likusi dalis
const EE_COUNTY = /^(harju|hiiu|ida-viru|jõgeva|järva|lääne|lääne-viru|põlva|pärnu|rapla|saare|tartu|valga|viljandi|võru)\s?(maa|maakond)$|^(ida|lääne)-viru$|\svald$/i;
export function splitEeAddr(raw) {
  const parts = String(raw || "")
    .split(",")
    .map(s => s.replace(/\b\d{5}\b/g, "").replace(/\s+/g, " ").trim())
    .filter(s => s && !EE_COUNTY.test(s));
  if (!parts.length) return ["", ""];
  // „Narva -Jõesuu“ → „Narva-Jõesuu“
  const city = parts.pop().replace(/\s*-\s*/g, "-");
  return [parts.join(", "), city];
}
function parseEe(html) {
  const out = new Map();
  for (const part of html.split(/<table\b/).slice(1)) {
    if (!/^[^>]*id="supsystic-table-\d+-/.test(part)) continue;
    for (const c of rowsOf(part.slice(0, part.indexOf("</table>")))) {
      const id = c[c.length - 1];
      if (!/^EE9\d{4}$/.test(id || "") || out.has(id) || c.length < 4) continue;
      const [addr, city] = splitEeAddr(c[2]);
      if (!c[0] || !city) continue;
      out.set(id, [id, c[0], addr, city, "EE"]);
    }
  }
  return [...out.values()];
}

const PARSERS = { LT: parseLt, LV: parseLv, EE: parseEe };
export function parseDpd(html, cc = "LT") {
  const p = PARSERS[cc];
  return p ? p(String(html || "")) : [];
}
// Rikiavimas: šalis, miestas, pavadinimas (kaip anksčiau Lietuvai)
export const sortDpd = list => list.sort((a, b) => a[4].localeCompare(b[4]) || a[3].localeCompare(b[3], "lt") || a[1].localeCompare(b[1], "lt"));

// ── v73b: DPD Pickup automatai Lenkijoje - oficialus DPD Polska puslapių žemėlapis (blisko.dpd.com.pl/sitemap1-4.xml,
// ~12 500 automatų). Adresas „automat-paczkowy-PL85681-warszawa-aleja-wladyslawa-reymonta/“ → numeris, miestas, gatvė.
// Adrese - be lietuviškų / lenkiškų raidžių, tad miestas atpažįstamas pagal Lenkijos miestų sąrašą (tools/pl-cities.json -
// tikri pavadinimai su raidėmis: „Łódź“), kitur (kaimai) - ilgiausia dažnai pasikartojanti pradžia; gatvė - didžiosiomis
// pirmosiomis raidėmis. Įrašas: [id, gatvė, id, miestas, „PL“] (adreso laukas - automato numeris, matomas sąraše).
export const DPD_PL_SITEMAPS = [1, 2, 3, 4].map(n => `https://blisko.dpd.com.pl/sitemap${n}.xml`);
export const DPD_PL_MIN = 1000;
const plFold = s =>
  String(s || "")
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const SMALL = new Set(["nad", "pod", "w", "i", "na", "z", "ze", "przy", "u", "do", "od", "im", "gen", "ks", "sw", "al", "ul", "pl", "os"]);
const titleCase = slug =>
  slug
    .split("-")
    .filter(Boolean)
    .map((w, i) => (i && SMALL.has(w) ? w : /^\d/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
export function parseDpdPl(xml, cities = []) {
  const slugs = [...String(xml || "").matchAll(/<loc>https?:\/\/blisko\.dpd\.com\.pl\/([a-z-]+?)-(PL\d{4,6})-([a-z0-9-]+?)\/?<\/loc>/gi)].map(m => ({ kind: m[1].toLowerCase(), id: m[2].toUpperCase(), rest: m[3].toLowerCase() }));
  // žinomi miestai (aplanko adreso forma → tikras pavadinimas); ilgiausi - pirmi („nowe-miasto-nad-pilica“, ne „nowe“)
  const known = new Map(cities.map(c => [plFold(c), c]));
  const knownKeys = [...known.keys()].sort((a, b) => b.length - a.length);
  // pradžių dažnis visuose adresuose (ir „punkt-…“) - kaimų pavadinimams
  const freq = new Map();
  for (const s of slugs) {
    const w = s.rest.split("-");
    for (let k = 1; k < w.length; k++) {
      const p = w.slice(0, k).join("-");
      freq.set(p, (freq.get(p) || 0) + 1);
    }
  }
  const out = new Map();
  for (const s of slugs) {
    if (s.kind !== "automat-paczkowy" || out.has(s.id)) continue;
    let city = "";
    let street = "";
    const hit = knownKeys.find(k => s.rest.startsWith(`${k}-`) || s.rest === k);
    if (hit) {
      city = known.get(hit);
      street = s.rest.slice(hit.length + 1);
    } else {
      const w = s.rest.split("-");
      let k = 1;
      // ilgesnė pradžia - tik jei ji tikrai kartojasi (bent 3 adresai) ir nėra gatvės žodis
      for (let j = 2; j < w.length; j++) {
        const p = w.slice(0, j).join("-");
        if ((freq.get(p) || 0) >= 3 && !SMALL.has(w[j - 1]) && !/^(aleja|ulica|plac|osiedle|rondo)$/.test(w[j - 1])) k = j;
        else break;
      }
      city = titleCase(w.slice(0, k).join("-"));
      street = w.slice(k).join("-");
    }
    const name = titleCase(street) || city;
    out.set(s.id, [s.id, name, s.id, city, "PL"]);
  }
  return [...out.values()].sort((a, b) => a[3].localeCompare(b[3], "pl") || a[1].localeCompare(b[1], "pl") || a[0].localeCompare(b[0]));
}
