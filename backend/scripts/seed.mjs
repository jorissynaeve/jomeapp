// Maakt een huishouden + gebruikers aan (bootstrap en tests). Node 18+.
// Gebruik:
//   PB_URL=http://127.0.0.1:8090 PB_ADMIN_EMAIL=... PB_ADMIN_PASS=... \
//   node scripts/seed.mjs "Familie" "ouder1@x.be:Naam1:wachtwoord1" "ouder2@x.be:Naam2:wachtwoord2"
const { PB_URL = "http://127.0.0.1:8090", PB_ADMIN_EMAIL, PB_ADMIN_PASS } = process.env;
if (!PB_ADMIN_EMAIL || !PB_ADMIN_PASS) throw new Error("Zet PB_ADMIN_EMAIL en PB_ADMIN_PASS");
const [householdName, ...userSpecs] = process.argv.slice(2);
if (!householdName || userSpecs.length === 0) throw new Error('Gebruik: seed.mjs "Huishouden" "email:naam:wachtwoord" ...');

async function api(path, method = "GET", body, token) {
  const res = await fetch(PB_URL + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(json)}`);
  return json;
}

const { token } = await api("/api/collections/_superusers/auth-with-password", "POST",
  { identity: PB_ADMIN_EMAIL, password: PB_ADMIN_PASS });
const household = await api("/api/collections/households/records", "POST", { name: householdName }, token);
console.log("household", household.id);
for (const spec of userSpecs) {
  const [email, name, password] = spec.split(":");
  const u = await api("/api/collections/users/records", "POST",
    { email, name, password, passwordConfirm: password, household: household.id, emailVisibility: true }, token);
  console.log("user", u.id, email);
}
