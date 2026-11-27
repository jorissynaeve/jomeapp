/// <reference path="../pb_data/types.d.ts" />
// Winkelcatalogus (gedeeld door alle huishoudens, enkel leesbaar voor aangemelde gebruikers, beheerd door de superuser)
// + een eigen logo per kaart (voor winkels die niet in de catalogus staan).
migrate((app) => {
  const stores = new Collection({
    type: "base",
    name: "stores",
    listRule: '@request.auth.id != ""',
    viewRule: '@request.auth.id != ""',
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { type: "text", name: "name", required: true, max: 100 },
      { type: "text", name: "slug", required: true, max: 100 },
      { type: "text", name: "aliases", max: 500 },       // komma-gescheiden extra zoektermen, bv. "xtra, colruyt xtra"
      { type: "text", name: "countries", max: 50 },      // bv. "BE,NL"
      { type: "text", name: "color", max: 20 },          // dominante kleur uit het logo, bv. "#e30613"
      {
        type: "file", name: "logo", maxSelect: 1, maxSize: 1048576,
        mimeTypes: ["image/png", "image/jpeg", "image/webp"],
        thumbs: ["128x128", "256x256"],
      },
      { type: "autodate", name: "created", onCreate: true },
      { type: "autodate", name: "updated", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE UNIQUE INDEX idx_stores_slug ON stores (slug)"],
  });
  app.save(stores);

  const cards = app.findCollectionByNameOrId("cards");
  cards.fields.add(new FileField({
    name: "logo", maxSelect: 1, maxSize: 1048576,
    mimeTypes: ["image/png", "image/jpeg", "image/webp"],
    thumbs: ["128x128", "256x256"],
  }));
  app.save(cards);
}, (app) => {
  try { app.delete(app.findCollectionByNameOrId("stores")); } catch (_) {}
  const cards = app.findCollectionByNameOrId("cards");
  cards.fields.removeByName("logo");
  app.save(cards);
});
