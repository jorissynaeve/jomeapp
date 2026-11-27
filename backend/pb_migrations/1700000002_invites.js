/// <reference path="../pb_data/types.d.ts" />
// Uitnodigingen: de superuser maakt er een aan (e-mail, naam, huishouden); de hook vult code, link en vervaldatum in.
// De uitgenodigde opent de link, kiest zelf een wachtwoord en krijgt een account (route /api/jome/join in pb_hooks).
migrate((app) => {
  const households = app.findCollectionByNameOrId("households");
  const invites = new Collection({
    type: "base",
    name: "invites",
    // Alles enkel voor de superuser (geen enkele API-regel): gewone gebruikers zien en maken geen uitnodigingen.
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { type: "relation", name: "household", collectionId: households.id, maxSelect: 1, required: true, cascadeDelete: true },
      { type: "email", name: "email", required: true },
      { type: "text", name: "name", max: 100 },
      { type: "text", name: "code", max: 100 },     // wordt door de hook ingevuld
      { type: "text", name: "link", max: 300 },     // kopieer deze link en stuur ze door
      { type: "date", name: "expires" },            // standaard 7 dagen
      { type: "date", name: "used_at" },            // gevuld zodra de uitnodiging gebruikt is
      { type: "autodate", name: "created", onCreate: true },
      { type: "autodate", name: "updated", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE UNIQUE INDEX idx_invites_code ON invites (code) WHERE code != ''"],
  });
  app.save(invites);
}, (app) => {
  try { app.delete(app.findCollectionByNameOrId("invites")); } catch (_) {}
});
