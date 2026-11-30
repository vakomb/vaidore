// Įkelia storage/<bucket>/… failus į naują Supabase projektą.
// Paleisti: SUPABASE_URL=https://<naujas>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<raktas> node restore-storage.mjs
// (service role raktas - naujas projektas → Settings → API Keys; niekur neįrašyti ir nekelti į GitHub)
import { readdir, readFile } from "node:fs/promises";
import { join, relative, extname } from "node:path";
const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!url || !key) throw new Error("Reikia SUPABASE_URL ir SUPABASE_SERVICE_ROLE_KEY");
const MIME = { ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png" };
async function* walk(d) { for (const e of await readdir(d, { withFileTypes: true })) e.isDirectory() ? yield* walk(join(d, e.name)) : yield join(d, e.name); }
let n = 0;
for await (const f of walk("storage")) {
  const [bucket, ...rest] = relative("storage", f).split(/[\\/]/);
  const path = rest.map(encodeURIComponent).join("/");
  const r = await fetch(`${url}/storage/v1/object/${bucket}/${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, apikey: key, "content-type": MIME[extname(f).toLowerCase()] || "application/octet-stream", "x-upsert": "true" },
    body: await readFile(f)
  });
  if (!r.ok) console.log("✗", f, r.status, await r.text()); else n++;
}
console.log(`Įkelta ${n} failų`);
