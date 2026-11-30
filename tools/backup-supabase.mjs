// Vienkartinė Supabase atsarginė kopija (GitHub Actions): duomenys iš laikinos lentelės vd_backup_tmp + visi Storage failai.
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
const sb = JSON.parse(await readFile("src/data/supabase.json", "utf8"));
const OUT = "backup";
const r = await fetch(`${sb.url}/rest/v1/vd_backup_tmp?select=id,data`, { headers: { apikey: sb.key } });
if (!r.ok) throw new Error(`vd_backup_tmp: ${r.status} ${await r.text()}`);
const rows = Object.fromEntries((await r.json()).map(x => [x.id, x.data]));
await mkdir(join(OUT, "db"), { recursive: true });
for (const [id, data] of Object.entries(rows)) await writeFile(join(OUT, "db", `${id}.json`), JSON.stringify(data, null, 2) + "\n");
// restore.sql: duomenys į naują projektą (po visų supabase/migrations)
const ORDER = ["families", "scents", "products", "categories", "product_categories", "note_media", "reviews", "settings"];
let sql = "-- Vaidore duomenų atkūrimas. Paleisti naujame projekte PO visų supabase/migrations/*.sql (SQL Editor).\nbegin;\n";
for (const t of [...ORDER].reverse()) sql += `delete from public.${t};\n`;
for (const t of ORDER) {
  const d = rows[t] || [];
  if (!d.length) continue;
  sql += `insert into public.${t} select * from jsonb_populate_recordset(null::public.${t}, $vdb$${JSON.stringify(d)}$vdb$::jsonb);\n`;
}
sql += "commit;\n";
await writeFile(join(OUT, "restore.sql"), sql);
// Storage failai (viešas bucket'as)
const objs = rows.storage_objects || [];
let ok = 0, bad = [];
const q = [...objs];
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let o; (o = q.shift()); ) {
    const url = `${sb.url}/storage/v1/object/public/${o.bucket}/${o.name.split("/").map(encodeURIComponent).join("/")}`;
    try {
      let res;
      for (let a = 0; a < 8; a++) {
        res = await fetch(url);
        if (res.status !== 429 && res.status < 500) break;
        await new Promise(w => setTimeout(w, 1500 * (a + 1)));
      }
      if (!res.ok) throw new Error(String(res.status));
      const p = join(OUT, "storage", o.bucket, o.name);
      await mkdir(dirname(p), { recursive: true });
      await writeFile(p, Buffer.from(await res.arrayBuffer()));
      ok++;
    } catch (e) { bad.push(`${o.name}: ${e.message}`); }
  }
}));
await writeFile(join(OUT, "storage-report.txt"), `Atsisiųsta ${ok} iš ${objs.length}\n${bad.join("\n")}\n`);
console.log(`db: ${Object.keys(rows).length} lentelės, storage: ${ok}/${objs.length}`, bad.slice(0, 5));
if (bad.length) process.exitCode = 1;
