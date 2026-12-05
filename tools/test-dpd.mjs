// v59: DPD Pickup paštomatų sąrašų skaitymas (tools/dpd-lockers.mjs) - Lietuva, Latvija, Estija.
// Fixtures - tikrų dpd.com puslapių ištraukos (tools/fixtures/dpd-*.html), be interneto. Paleisti: node tools/test-dpd.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DPD_MIN, parseDpd, splitEeAddr, sortDpd, parseDpdPl } from "./dpd-lockers.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fx = cc => fs.readFileSync(path.join(root, "tools", "fixtures", `dpd-${cc.toLowerCase()}.html`), "utf8");
let failed = 0;
const check = (ok, msg) => {
  console.log(`${ok ? "✓" : "✗"} ${msg}`);
  if (!ok) failed++;
};
const row = (list, name) => list.find(r => r[1] === name);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Lietuva (v42h) - kaip anksčiau: numeris, didžiųjų miestų lentelės ir lentelės su miestu pirmame stulpelyje
const lt = parseDpd(fx("LT"), "LT");
check(lt.length === 6 && lt.every(r => /^LT9\d{4}$/.test(r[0]) && r[4] === "LT"), `LT: 6 paštomatai su numeriais LT9xxxx (${lt.length})`);
check(same(row(lt, "Amatų skveras DPD paštomatas 415"), ["LT90415", "Amatų skveras DPD paštomatas 415", "Švitrigailos g. 13", "Vilnius", "LT"]), "LT: Vilniaus lentelė - adresas be pašto kodo, miestas pagal lentelę");
check(same(row(lt, "Jazminų Lidl DPD paštomatas 276"), ["LT90276", "Jazminų Lidl DPD paštomatas 276", "Jazminų g. 32A", "Alytus", "LT"]), "LT: kiti miestai - miestas pirmame stulpelyje");

// Latvija - miestas iš išskleidžiamos dalies antraštės, numerio nėra, mobiliosios lentelių kopijos ir išėmimo laikai praleidžiami
const lv = parseDpd(fx("LV"), "LV");
check(lv.length === 10 && lv.every(r => r[0] === "" && r[4] === "LV"), `LV: 10 paštomatų, be numerio (${lv.length})`);
check(same(row(lv, "Paku Skapis Akropole"), ["", "Paku Skapis Akropole", "Latgales iela 257", "Rīga", "LV"]), "LV: Rīga - pavadinimas, adresas be LV-xxxx, miestas");
check(same(row(lv, "Paku Skapis Sāga"), ["", "Paku Skapis Sāga", "Biķeru iela 4", "Dreiliņi", "LV"]) && lv.filter(r => r[1] === "Paku Skapis Sāga").length === 1, "LV: mobilioji lentelės kopija nedubliuoja");
check(same(row(lv, "Paku Skapis TC A7"), ["", "Paku Skapis TC A7", '"Džutas", Krustkalni', "Krustkalni", "LV"]), "LV: miestas be paaiškinimo skliaustuose („Krustkalni (Ķekavas novads)“)");
check(same(row(lv, "Paku Skapis Lizums"), ["", "Paku Skapis Lizums", "Vecozoli", "Lizums", "LV"]), "LV: adresas be numerio ir pašto kodo");
check(!lv.some(r => /^(Aglona|Ainaži|Pilsēta|Nosaukums|Adrese)$/.test(r[1])), "LV: miestų išėmimo laikų lentelė ir antraštės - ne paštomatai");

// Estija - numeris EE9xxxx, laisvos formos adresas
const ee = parseDpd(fx("EE"), "EE");
check(ee.length === 8 && ee.every(r => /^EE9\d{4}$/.test(r[0]) && r[4] === "EE"), `EE: 8 paštomatai su numeriais EE9xxxx (${ee.length})`);
check(same(row(ee, "Abja-Paluoja Konsum"), ["EE90105", "Abja-Paluoja Konsum", "Pärnu mnt 13", "Abja-Paluoja", "EE"]), "EE: „gatvė, miestas, kodas apskritis“");
check(same(row(ee, "Tallinna Kristiine keskus").slice(2, 4), ["Endla 45", "Tallinn"]) && same(row(ee, "Tallinna J.Vilmsi 47").slice(2, 4), ["J.Vilmsi 47", "Tallinn"]), "EE: „gatvė, kodas miestas“ ir „gatvė, miestas kodas“");
check(same(row(ee, "Toila Meie kauplus").slice(2, 4), ["Pikk 18a", "Toila"]) && same(row(ee, "Narva-Jõesuu Konsum").slice(2, 4), ["J. Poska 26", "Narva-Jõesuu"]), "EE: apskritis be „maa“ (Ida-Viru) atmetama, „Narva -Jõesuu“ sutvarkoma");
check(same(row(ee, "Rapla jaama Hepa").slice(2, 4), ["Viljandi mnt 124", "Rapla"]) && same(row(ee, "Haaslava Meie kauplus").slice(2, 4), ["", "Haaslava"]), "EE: valsčius (vald) atmetamas; be gatvės - tik miestas");
const EE_CASES = [
  ["Taevavärava tee 1, Lehmja 75306", ["Taevavärava tee 1", "Lehmja"]],
  ["Instituudi tee 2, 76902, Harku, Harjumaa", ["Instituudi tee 2", "Harku"]],
  ["Mahtra 1, 13811 Tallinn, Harjumaa", ["Mahtra 1", "Tallinn"]],
  ["Linnamäe, 91001 Lääne maakond", ["", "Linnamäe"]],
  ["Järveküla tee 50, Kohtla-Järve, 30321 Ida-Virumaa,", ["Järveküla tee 50", "Kohtla-Järve"]]
];
check(EE_CASES.every(([a, want]) => same(splitEeAddr(a), want)), `EE: adresų formos (${EE_CASES.map(([a]) => same(splitEeAddr(a), EE_CASES.find(c => c[0] === a)[1]) ? "" : `${a} → ${splitEeAddr(a)}`).filter(Boolean).join("; ") || "visos"})`);

// Nežinoma šalis - tuščias sąrašas; rikiavimas - šalis, miestas, pavadinimas
check(parseDpd(fx("LT"), "PL").length === 0, "nežinoma šalis - tuščias sąrašas");
const all = sortDpd([...ee, ...lv, ...lt]);
check(all[0][4] === "EE" && all[all.length - 1][4] === "LV" && all.filter(r => r[4] === "LT")[0][3] === "Akademija", "rikiavimas: šalis → miestas → pavadinimas");

// Repozitorijos kopija (src/data/dpd-lockers.json) - naudojama, kai DPD puslapis nepasiekiamas surinkimo metu
const snap = JSON.parse(fs.readFileSync(path.join(root, "src", "data", "dpd-lockers.json"), "utf8"));
const by = cc => snap.list.filter(r => r[4] === cc);
check(
  ["LT", "LV", "EE"].every(cc => by(cc).length >= DPD_MIN[cc]) && snap.list.every(r => r.length === 5 && r[1] && r[3]),
  `kopija: LT ${by("LT").length}, LV ${by("LV").length}, EE ${by("EE").length} paštomatų (${snap.updated})`
);
check(by("EE").every(r => /^EE9\d{4}$/.test(r[0])) && by("LT").every(r => /^LT9\d{4}$/.test(r[0])) && new Set(snap.list.map(r => r[0] || `${r[1]}|${r[2]}`)).size === snap.list.length, "kopija: numeriai teisingi, be dublikatų");

// v73b: Lenkija - DPD Polska puslapių žemėlapis (tik automatai, miestas su lenkiškomis raidėmis iš tools/pl-cities.json)
const pl = parseDpdPl(fs.readFileSync(path.join(root, "tools/fixtures/dpd-pl-sitemap.xml"), "utf8"), JSON.parse(fs.readFileSync(path.join(root, "tools/pl-cities.json"), "utf8")));
const plId = id => pl.find(r => r[0] === id) || [];
check(pl.length === 6 && !pl.some(r => r[0] === "PL16148" || r[0] === "PL16150"), `PL: tik automatai (${pl.length}), punktai praleidžiami`);
check(plId("PL85681").join("|") === "PL85681|Aleja Wladyslawa Reymonta|PL85681|Warszawa|PL", `PL: Warszawa, gatvė (${plId("PL85681").join("|")})`);
check(plId("PL88094")[3] === "Łódź" && plId("PL17813")[3] === "Nowe Miasto nad Pilicą" && plId("PL83650")[3] === "Grodzisk Wielkopolski" && plId("PL86583")[3] === "Ostrołęka", "PL: miestai su lenkiškomis raidėmis, keli žodžiai");
check(plId("PL16149")[3] === "Makoszyce" && plId("PL16149")[1] === "Makoszyce", "PL: kaimas be miestų sąrašo");
check(pl[0][3] === "Grodzisk Wielkopolski" && pl[pl.length - 1][3] === "Warszawa", "PL: rikiavimas pagal miestą");

console.log(failed ? `\n${failed} patikrinimai nepavyko` : "\nDPD paštomatų testai praėjo");
process.exit(failed ? 1 : 0);
