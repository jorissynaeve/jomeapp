/// <reference path="../pb_data/types.d.ts" />

// 1) Bij het aanmaken van een uitnodiging: code, link en vervaldatum invullen.
onRecordCreateRequest((e) => {
  const code = $security.randomString(24);
  const base = String($os.getenv("JOME_BASE_URL") || "").replace(/\/+$/, "");
  e.record.set("code", code);
  e.record.set("link", base + "/?invite=" + code);
  if (!e.record.getString("expires")) {
    e.record.set("expires", new DateTime(new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString()));
  }
  e.next();
}, "invites");

// 2) Publieke route: uitnodiging inwisselen voor een account. Altijd dezelfde, algemene foutmelding bij een ongeldige code.
routerAdd("POST", "/api/jome/join", (e) => {
  const body = e.requestInfo().body || {};
  const code = String(body.code || "").trim();
  const password = String(body.password || "");
  const name = String(body.name || "").trim();
  const INVALID = "Deze uitnodiging is ongeldig, verlopen of al gebruikt.";

  if (password.length < 8) throw new BadRequestError("Het wachtwoord moet minstens 8 tekens hebben.");
  if (code.length < 16) throw new NotFoundError(INVALID);

  let invite;
  try {
    invite = $app.findFirstRecordByData("invites", "code", code);
  } catch (_) {
    throw new NotFoundError(INVALID);
  }
  if (invite.getString("used_at")) throw new NotFoundError(INVALID);
  const exp = invite.getDateTime("expires");
  if (!exp.isZero() && exp.time().unix() < Math.floor(Date.now() / 1000)) throw new NotFoundError(INVALID);

  const email = invite.getString("email");
  const existing = (() => { try { return $app.findAuthRecordByEmail("users", email); } catch (_) { return null; } })();
  if (existing) throw new BadRequestError("Er bestaat al een account met dit e-mailadres.");

  const users = $app.findCollectionByNameOrId("users");
  $app.runInTransaction((tx) => {
    const user = new Record(users);
    user.set("email", email);
    user.set("emailVisibility", true);
    user.set("verified", true);
    user.set("name", name || invite.getString("name"));
    user.set("household", invite.getString("household"));
    user.setPassword(password);
    tx.save(user);

    invite.set("used_at", new DateTime());
    tx.save(invite);
  });

  return e.json(200, { email: email });
});
