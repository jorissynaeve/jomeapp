// Test van de winkelcatalogus en kaartlogo's, tegen een lokale PocketBase met de testgebruikers (seed.mjs) en geïmporteerde winkels.
//   node scripts/test-stores.mjs
import assert from "node:assert/strict";
const PB = process.env.PB_URL ?? "http://127.0.0.1:8090";
async function call(path, { method = "GET", body, token } = {}) {
  const res = await fetch(PB + path, {
    method,
    headers: { ...(body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: token } : {}) },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  const ct = res.headers.get("content-type") ?? "";
  return { status: res.status, ct, json: ct.includes("json") ? await res.json().catch(() => ({})) : null };
}
const login = async (e, p) => (await call("/api/collections/users/auth-with-password", { method: "POST", body: { identity: e, password: p } })).json;
const A = await login("a@test.be", "Passw0rd-aaa111");
const B = await login("b@test.be", "Passw0rd-bbb222");
const C = await login("c@test.be", "Passw0rd-ccc333");
let pass = 0;
const ok = (n) => { pass++; console.log("  ok  ", n); };

// 1x1 PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

// catalogus
let r = await call("/api/collections/stores/records?perPage=1");
assert.equal(r.json.items?.length ?? 0, 0); ok("anoniem ziet de catalogus niet");
r = await call("/api/collections/stores/records?perPage=200", { token: A.token });
assert.ok(r.json.totalItems >= 50, `verwacht >=50, kreeg ${r.json.totalItems}`); ok(`aangemelde gebruiker ziet de catalogus (${r.json.totalItems} winkels)`);
const store = r.json.items.find((s) => s.slug === "colruyt");
assert.ok(store && store.logo && store.color && store.aliases.includes("xtra")); ok("winkel heeft logo, kleur en zoektermen");
r = await call("/api/collections/stores/records/" + store.id, { method: "PATCH", token: A.token, body: { name: "Gehackt" } });
assert.notEqual(r.status, 200); ok("gebruiker kan winkel niet wijzigen");
r = await call("/api/collections/stores/records", { method: "POST", token: A.token, body: { name: "x", slug: "x" } });
assert.notEqual(r.status, 200); ok("gebruiker kan geen winkel toevoegen");
r = await call("/api/collections/stores/records/" + store.id, { method: "DELETE", token: A.token });
assert.notEqual(r.status, 204); ok("gebruiker kan winkel niet verwijderen");
r = await call(`/api/files/stores/${store.id}/${store.logo}?thumb=128x128`);
assert.equal(r.status, 200); assert.match(r.ct, /image\/png/); ok("logo-bestand (thumbnail 128x128) wordt geserveerd");

// kaartlogo
const stamp = Date.now();
r = await call("/api/collections/cards/records", { method: "POST", token: A.token, body: { household: A.record.household, name: `Logo-test ${stamp}`, number: "123", format: "code128" } });
assert.equal(r.status, 200); const card = r.json;
const upload = (token, mime = "image/png", name = "logo.png", data = PNG) => {
  const f = new FormData(); f.set("logo", new Blob([data], { type: mime }), name);
  return call("/api/collections/cards/records/" + card.id, { method: "PATCH", token, body: f });
};
r = await upload(A.token);
assert.equal(r.status, 200); assert.ok(r.json.logo); ok("A kan een logo bij de kaart uploaden");
r = await call("/api/collections/cards/records/" + card.id, { token: B.token });
assert.ok(r.json.logo); ok("partner B ziet het logo van de kaart");
r = await upload(C.token);
assert.notEqual(r.status, 200); ok("C (ander huishouden) kan geen logo uploaden");
r = await upload(A.token, "text/plain", "x.txt", Buffer.from("geen afbeelding"));
assert.equal(r.status, 400); ok("geen-afbeelding wordt geweigerd");
r = await upload(A.token, "image/png", "groot.png", Buffer.concat([PNG, Buffer.alloc(1.2 * 1024 * 1024)]));
assert.equal(r.status, 400); ok("logo groter dan 1 MB wordt geweigerd");

console.log(`\n${pass} controles geslaagd`);
