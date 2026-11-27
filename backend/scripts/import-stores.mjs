// Importeert de winkelcatalogus (stores.json + logos/*.png) in PocketBase. Veilig om opnieuw te draaien (bestaande winkels
// worden bijgewerkt op basis van `slug`). Node 18+.
//
//   PB_URL=https://jomeapp.jorissynaeve.be PB_ADMIN_EMAIL=... PB_ADMIN_PASS=... \
//   node backend/scripts/import-stores.mjs <map-of-zip>
//
// <map-of-zip>: de uitgepakte map `logos-export` of het bestand `jomeapp-logos.zip` (wordt met `tar` uitgepakt, aanwezig in Windows 10+).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const { PB_URL = "http://127.0.0.1:8090", PB_ADMIN_EMAIL, PB_ADMIN_PASS } = process.env;
if (!PB_ADMIN_EMAIL || !PB_ADMIN_PASS) throw new Error("Zet PB_ADMIN_EMAIL en PB_ADMIN_PASS (superuser).");
let src = process.argv[2];
if (!src) throw new Error("Gebruik: import-stores.mjs <map-of-zip>");

if (/\.zip$/i.test(src)) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "jome-logos-"));
  execFileSync("tar", ["-xf", src, "-C", tmp]);
  src = tmp;
}
const manifest = JSON.parse(fs.readFileSync(path.join(src, "stores.json"), "utf8"));

async function api(p, { method = "GET", body, token } = {}) {
  const res = await fetch(PB_URL + p, {
    method,
    headers: { ...(body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: token } : {}) },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${p} -> ${res.status} ${JSON.stringify(json)}`);
  return json;
}

const { token } = await api("/api/collections/_superusers/auth-with-password", {
  method: "POST", body: { identity: PB_ADMIN_EMAIL, password: PB_ADMIN_PASS },
});

let created = 0, updated = 0;
for (const s of manifest) {
  const form = new FormData();
  form.set("name", s.name);
  form.set("slug", s.slug);
  form.set("aliases", (s.aliases ?? []).join(", "));
  form.set("countries", (s.countries ?? []).join(","));
  form.set("color", s.color ?? "");
  const file = path.join(src, s.logo);
  form.set("logo", new Blob([fs.readFileSync(file)], { type: "image/png" }), path.basename(file));

  const existing = await api(`/api/collections/stores/records?filter=${encodeURIComponent(`slug="${s.slug}"`)}&perPage=1`, { token });
  if (existing.items.length) {
    await api(`/api/collections/stores/records/${existing.items[0].id}`, { method: "PATCH", body: form, token });
    updated++;
  } else {
    await api("/api/collections/stores/records", { method: "POST", body: form, token });
    created++;
  }
}
console.log(`klaar: ${created} aangemaakt, ${updated} bijgewerkt (${manifest.length} winkels)`);
