// Test van de uitnodigingsflow tegen een lokale PocketBase.
//   PB_ADMIN_EMAIL=... PB_ADMIN_PASS=... node scripts/test-invites.mjs <householdId>
import assert from "node:assert/strict";
const PB = process.env.PB_URL ?? "http://127.0.0.1:8090";
const { PB_ADMIN_EMAIL, PB_ADMIN_PASS } = process.env;
const [hh] = process.argv.slice(2);

async function call(path, { method = "GET", body, token } = {}) {
  const res = await fetch(PB + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
let pass = 0;
const ok = (n) => { pass++; console.log("  ok  ", n); };

const admin = (await call("/api/collections/_superusers/auth-with-password", { method: "POST", body: { identity: PB_ADMIN_EMAIL, password: PB_ADMIN_PASS } })).json.token;
const stamp = Date.now();
const email = `uitgenodigd${stamp}@test.be`;

// uitnodiging aanmaken
let r = await call("/api/collections/invites/records", { method: "POST", token: admin, body: { household: hh, email, name: "Nieuwe Persoon" } });
assert.equal(r.status, 200, JSON.stringify(r.json));
const inv = r.json;
assert.match(inv.code, /^[A-Za-z0-9]{24}$/); assert.ok(inv.link.endsWith("/?invite=" + inv.code)); assert.ok(inv.expires);
ok(`uitnodiging aangemaakt, link: ${inv.link}`);

// gewone gebruiker mag geen uitnodigingen zien of maken
const a = (await call("/api/collections/users/auth-with-password", { method: "POST", body: { identity: "a@test.be", password: "Passw0rd-aaa111" } })).json;
r = await call("/api/collections/invites/records", { token: a.token });
assert.notEqual(r.status, 200); ok("gewone gebruiker kan uitnodigingen niet lezen");
r = await call("/api/collections/invites/records", { method: "POST", token: a.token, body: { household: hh, email: "x@x.be" } });
assert.notEqual(r.status, 200); ok("gewone gebruiker kan geen uitnodiging maken");

// foutgevallen
r = await call("/api/jome/join", { method: "POST", body: { code: inv.code, password: "kort" } });
assert.equal(r.status, 400); ok("te kort wachtwoord geweigerd");
r = await call("/api/jome/join", { method: "POST", body: { code: "A".repeat(24), password: "GoedWachtwoord1" } });
assert.equal(r.status, 404); ok("onbekende code geweigerd (404, algemene melding)");
r = await call("/api/jome/join", { method: "POST", body: { password: "GoedWachtwoord1" } });
assert.equal(r.status, 404); ok("zonder code geweigerd");

// inwisselen
r = await call("/api/jome/join", { method: "POST", body: { code: inv.code, password: "GoedWachtwoord1", name: "Zelf Gekozen" } });
assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(r.json.email, email); ok("uitnodiging ingewisseld");

const u = await call("/api/collections/users/auth-with-password", { method: "POST", body: { identity: email, password: "GoedWachtwoord1" } });
assert.equal(u.status, 200); assert.equal(u.json.record.household, hh); assert.equal(u.json.record.name, "Zelf Gekozen");
ok("nieuwe gebruiker kan aanmelden, zit in het juiste huishouden");

// zelfde uitnodiging nogmaals = geweigerd
r = await call("/api/jome/join", { method: "POST", body: { code: inv.code, password: "AnderWachtwoord1" } });
assert.equal(r.status, 404); ok("uitnodiging is maar één keer bruikbaar");

// nieuwe gebruiker ziet data van zijn huishouden, niet van een ander
r = await call("/api/collections/lists/records", { token: u.json.token });
assert.equal(r.status, 200); assert.ok(r.json.items.every((l) => l.household === hh)); ok("nieuwe gebruiker ziet enkel zijn huishouden");

// verlopen uitnodiging
r = await call("/api/collections/invites/records", { method: "POST", token: admin, body: { household: hh, email: `oud${stamp}@test.be`, expires: "2020-01-01 00:00:00.000Z" } });
assert.equal(r.status, 200);
r = await call("/api/jome/join", { method: "POST", body: { code: r.json.code, password: "GoedWachtwoord1" } });
assert.equal(r.status, 404); ok("verlopen uitnodiging geweigerd");

// bestaand e-mailadres
r = await call("/api/collections/invites/records", { method: "POST", token: admin, body: { household: hh, email: "b@test.be" } });
r = await call("/api/jome/join", { method: "POST", body: { code: r.json.code, password: "GoedWachtwoord1" } });
assert.equal(r.status, 400); ok("bestaand e-mailadres geweigerd");

console.log(`\n${pass} controles geslaagd`);
