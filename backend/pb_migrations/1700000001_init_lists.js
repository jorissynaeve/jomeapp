/// <reference path="../pb_data/types.d.ts" />
// Fase 1: huishouden, boodschappenlijsten en items.
// Toegangsmodel: een gebruiker hoort bij precies één huishouden en ziet enkel data van dat huishouden.
migrate((app) => {
  // --- households ---------------------------------------------------------
  const households = new Collection({
    type: "base",
    name: "households",
    // Enkel het eigen huishouden zichtbaar; aanmaken/wijzigen enkel via superuser (admin UI / seed script).
    listRule: '@request.auth.id != "" && id = @request.auth.household',
    viewRule: '@request.auth.id != "" && id = @request.auth.household',
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { type: "text", name: "name", required: true, max: 100 },
      { type: "autodate", name: "created", onCreate: true },
      { type: "autodate", name: "updated", onCreate: true, onUpdate: true },
    ],
  });
  app.save(households);

  // --- users: koppel aan huishouden ---------------------------------------
  const users = app.findCollectionByNameOrId("users");
  users.fields.add(new RelationField({
    name: "household",
    collectionId: households.id,
    maxSelect: 1,
    required: false,
  }));
  // Gebruikers mogen hun eigen huishouden of e-mailadres niet wijzigen.
  users.updateRule = 'id = @request.auth.id && @request.body.household:isset = false';
  users.createRule = null; // accounts worden aangemaakt via uitnodiging/seed, niet via open registratie
  app.save(users);

  // --- lists --------------------------------------------------------------
  const lists = new Collection({
    type: "base",
    name: "lists",
    listRule: '@request.auth.household != "" && @request.auth.household = household',
    viewRule: '@request.auth.household != "" && @request.auth.household = household',
    createRule: '@request.auth.household != "" && @request.auth.household = @request.body.household',
    updateRule: '@request.auth.household = household && @request.body.household:isset = false',
    deleteRule: '@request.auth.household = household',
    fields: [
      { type: "relation", name: "household", collectionId: households.id, maxSelect: 1, required: true, cascadeDelete: true },
      { type: "text", name: "name", required: true, max: 100 },
      { type: "text", name: "store", max: 100 },            // later te koppelen aan een klantenkaart
      { type: "number", name: "sort" },
      { type: "bool", name: "deleted" },                     // tombstone: zodat offline wijzigingen niets laten herleven
      { type: "autodate", name: "created", onCreate: true },
      { type: "autodate", name: "updated", onCreate: true, onUpdate: true },
    ],
    indexes: [
      "CREATE INDEX idx_lists_household ON lists (household)",
      "CREATE INDEX idx_lists_updated ON lists (updated)",
    ],
  });
  app.save(lists);

  // --- items --------------------------------------------------------------
  // household is gedenormaliseerd zodat de regels snel en eenvoudig blijven.
  const items = new Collection({
    type: "base",
    name: "items",
    listRule: '@request.auth.household != "" && @request.auth.household = household',
    viewRule: '@request.auth.household != "" && @request.auth.household = household',
    createRule: '@request.auth.household != "" && @request.auth.household = @request.body.household && @request.auth.household = @request.body.list.household',
    updateRule: '@request.auth.household = household && @request.body.household:isset = false && @request.body.list:isset = false',
    deleteRule: '@request.auth.household = household',
    fields: [
      { type: "relation", name: "household", collectionId: households.id, maxSelect: 1, required: true, cascadeDelete: true },
      { type: "relation", name: "list", collectionId: lists.id, maxSelect: 1, required: true, cascadeDelete: true },
      { type: "text", name: "name", required: true, max: 200 },
      { type: "text", name: "qty", max: 50 },
      { type: "text", name: "category", max: 50 },
      { type: "bool", name: "checked" },
      { type: "relation", name: "checked_by", collectionId: users.id, maxSelect: 1 },
      { type: "number", name: "sort" },
      { type: "bool", name: "deleted" },
      { type: "autodate", name: "created", onCreate: true },
      { type: "autodate", name: "updated", onCreate: true, onUpdate: true },
    ],
    indexes: [
      "CREATE INDEX idx_items_list ON items (list)",
      "CREATE INDEX idx_items_household_updated ON items (household, updated)",
    ],
  });
  app.save(items);
}, (app) => {
  for (const name of ["items", "lists", "households"]) {
    try { app.delete(app.findCollectionByNameOrId(name)); } catch (_) {}
  }
  const users = app.findCollectionByNameOrId("users");
  users.fields.removeByName("household");
  app.save(users);
});
