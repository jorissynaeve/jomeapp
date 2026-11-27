/// <reference path="../pb_data/types.d.ts" />
// Fase 2: klantenkaarten, gedeeld per huishouden. Zelfde toegangsmodel en tombstones als lists/items.
migrate((app) => {
  const households = app.findCollectionByNameOrId("households");
  const cards = new Collection({
    type: "base",
    name: "cards",
    listRule: '@request.auth.household != "" && @request.auth.household = household',
    viewRule: '@request.auth.household != "" && @request.auth.household = household',
    createRule: '@request.auth.household != "" && @request.auth.household = @request.body.household',
    updateRule: '@request.auth.household = household && @request.body.household:isset = false',
    deleteRule: '@request.auth.household = household',
    fields: [
      { type: "relation", name: "household", collectionId: households.id, maxSelect: 1, required: true, cascadeDelete: true },
      { type: "text", name: "name", required: true, max: 100 },
      { type: "text", name: "number", required: true, max: 200 },     // de waarde in de barcode
      {
        type: "select", name: "format", required: true, maxSelect: 1,
        values: ["ean13", "ean8", "upca", "code128", "code39", "itf", "codabar", "qr", "none"],
      },
      { type: "text", name: "color", max: 20 },                       // optioneel, bv. "#e30613"
      { type: "text", name: "note", max: 300 },
      { type: "bool", name: "deleted" },                               // tombstone, zoals bij lijsten
      { type: "autodate", name: "created", onCreate: true },
      { type: "autodate", name: "updated", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE INDEX idx_cards_household_updated ON cards (household, updated)"],
  });
  app.save(cards);
}, (app) => {
  try { app.delete(app.findCollectionByNameOrId("cards")); } catch (_) {}
});
