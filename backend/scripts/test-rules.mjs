// Test van toegangsregels tegen een lokale PocketBase met 2 huishoudens (zie seed.mjs).
//   node scripts/test-rules.mjs <hhA> <hhB>   (ids van huishouden A en B)
import assert from "node:assert/strict";
const PB = process.env.PB_URL ?? "http://127.0.0.1:8090";
const [hhA, hhB] = process.argv.slice(2);

async function call(path, { method = "GET", body, token } = {}) {
  const res = await fetch(PB + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const login = async (email, password) =>
  (await call("/api/collections/users/auth-with-password", { method: "POST", body: { identity: email, password } })).json;
const A = await login("a@test.be", "Passw0rd-aaa111");
const B = await login("b@test.be", "Passw0rd-bbb222");
const C = await login("c@test.be", "Passw0rd-ccc333");
let pass = 0;
const ok = (name) => { pass++; console.log("  ok  ", name); };

// 1. lijst + items in eigen huishouden
let r = await call("/api/collections/lists/records", { method: "POST", token: A.token, body: { household: hhA, name: "Colruyt" } });
assert.equal(r.status, 200); const list = r.json; ok("A maakt lijst in eigen huishouden");

r = await call("/api/collections/lists/records", { method: "POST", token: A.token, body: { household: hhB, name: "Hack" } });
assert.notEqual(r.status, 200); ok("A kan GEEN lijst in vreemd huishouden maken");

r = await call("/api/collections/items/records", { method: "POST", token: A.token,
  body: { id: "clientid0000001", household: hhA, list: list.id, name: "Melk" } });
assert.equal(r.status, 200); assert.equal(r.json.id, "clientid0000001"); ok("A maakt item met client-gegenereerd id");

r = await call("/api/collections/items/records", { method: "POST", token: A.token,
  body: { id: "clientid0000001", household: hhA, list: list.id, name: "Melk" } });
assert.equal(r.status, 400); ok("zelfde id opnieuw = 400 (client behandelt als succes: idempotent)");

// 2. item in eigen huishouden maar op lijst van ander huishouden
const other = await call("/api/collections/lists/records", { method: "POST", token: C.token, body: { household: hhB, name: "Carl" } });
r = await call("/api/collections/items/records", { method: "POST", token: A.token,
  body: { household: hhA, list: other.json.id, name: "Smokkel" } });
assert.notEqual(r.status, 200); ok("A kan geen item op lijst van ander huishouden zetten");

// 3. partner (zelfde huishouden) ziet en wijzigt
r = await call("/api/collections/items/records", { token: B.token });
assert.equal(r.json.totalItems, 1); ok("B (zelfde huishouden) ziet het item");
r = await call("/api/collections/items/records/clientid0000001", { method: "PATCH", token: B.token, body: { checked: true, checked_by: B.record.id } });
assert.equal(r.status, 200); assert.equal(r.json.checked, true); ok("B kan item afvinken");

// 4. vreemd huishouden: niets zichtbaar of wijzigbaar
r = await call("/api/collections/items/records", { token: C.token });
assert.equal(r.json.totalItems, 0); ok("C ziet geen items van A");
r = await call("/api/collections/items/records/clientid0000001", { token: C.token });
assert.equal(r.status, 404); ok("C kan item van A niet openen (404)");
r = await call("/api/collections/items/records/clientid0000001", { method: "PATCH", token: C.token, body: { name: "x" } });
assert.notEqual(r.status, 200); ok("C kan item van A niet wijzigen");
r = await call("/api/collections/items/records/clientid0000001", { method: "DELETE", token: C.token });
assert.notEqual(r.status, 204); ok("C kan item van A niet verwijderen");
r = await call("/api/collections/households/records", { token: C.token });
assert.equal(r.json.totalItems, 1); assert.equal(r.json.items[0].id, hhB); ok("C ziet enkel eigen huishouden");

// 5. verplaatsen verboden
r = await call("/api/collections/items/records/clientid0000001", { method: "PATCH", token: A.token, body: { household: hhB } });
assert.notEqual(r.status, 200); ok("household van item kan niet gewijzigd worden");
r = await call("/api/collections/users/records/" + A.record.id, { method: "PATCH", token: A.token, body: { household: hhB } });
assert.notEqual(r.status, 200); ok("gebruiker kan eigen household niet wijzigen");

// 6. geen open registratie, geen anonieme toegang
r = await call("/api/collections/users/records", { method: "POST", body: { email: "x@x.be", password: "Passw0rd-xxx999", passwordConfirm: "Passw0rd-xxx999" } });
assert.notEqual(r.status, 200); ok("open registratie is uit");
r = await call("/api/collections/lists/records");
assert.equal(r.json.totalItems ?? 0, 0); ok("anoniem ziet niets");

console.log(`\n${pass} controles geslaagd`);

// ---- klantenkaarten ----------------------------------------------------------------------------
r = await call("/api/collections/cards/records", { method: "POST", token: A.token,
  body: { id: "cardid000000001", household: hhA, name: "Colruyt", number: "5449000000996", format: "ean13" } });
assert.equal(r.status, 200); ok("A maakt kaart met client-id");
r = await call("/api/collections/cards/records", { method: "POST", token: A.token,
  body: { household: hhA, name: "Fout", number: "1", format: "bestaat-niet" } });
assert.notEqual(r.status, 200); ok("ongeldig barcodetype geweigerd");
r = await call("/api/collections/cards/records", { method: "POST", token: A.token,
  body: { household: hhB, name: "Hack", number: "1", format: "qr" } });
assert.notEqual(r.status, 200); ok("A kan geen kaart in vreemd huishouden maken");
r = await call("/api/collections/cards/records", { token: B.token });
assert.equal(r.json.totalItems, 1); ok("partner B ziet de kaart");
r = await call("/api/collections/cards/records/cardid000000001", { method: "PATCH", token: B.token, body: { name: "Colruyt Xtra" } });
assert.equal(r.status, 200); ok("partner B kan de kaart aanpassen");
r = await call("/api/collections/cards/records", { token: C.token });
assert.equal(r.json.totalItems, 0); ok("C ziet geen kaarten van A");
r = await call("/api/collections/cards/records/cardid000000001", { method: "PATCH", token: C.token, body: { name: "x" } });
assert.notEqual(r.status, 200); ok("C kan kaart van A niet wijzigen");
r = await call("/api/collections/cards/records/cardid000000001", { method: "PATCH", token: A.token, body: { household: hhB } });
assert.notEqual(r.status, 200); ok("household van kaart kan niet gewijzigd worden");
r = await call("/api/collections/cards/records");
assert.equal(r.json.totalItems ?? 0, 0); ok("anoniem ziet geen kaarten");
console.log(`\n${pass} controles geslaagd (incl. kaarten)`);
