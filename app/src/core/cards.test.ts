import { test } from "node:test";
import assert from "node:assert/strict";
// @zxing/library is CommonJS: in Node-ESM enkel via de default-export te importeren.
import zxing from "@zxing/library";
import { cleanNumber, encodeCard, filterCards, validateCard, type CardFormat } from "./cards.ts";

const { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } = zxing;

/** Bitmap (luminantie) van een gecodeerde kaart, met stille zone, zoals de app ze zal tekenen. */
function bitmapOf(enc: ReturnType<typeof encodeCard>) {
  if (enc.kind === "none") throw new Error("geen barcode");
  const scale = 4, quiet = 10;
  if (enc.kind === "bars") {
    const w = (enc.modules.length + quiet * 2) * scale, h = 80;
    const px = new Uint8ClampedArray(w * h).fill(255);
    for (let i = 0; i < enc.modules.length; i++) {
      if (enc.modules[i] !== "1") continue;
      for (let y = 0; y < h; y++) for (let x = 0; x < scale; x++) px[y * w + (quiet + i) * scale + x] = 0;
    }
    return { px, w, h };
  }
  const n = enc.size, w = (n + quiet * 2) * scale, h = w;
  const px = new Uint8ClampedArray(w * h).fill(255);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!enc.data[r * n + c]) continue;
    for (let y = 0; y < scale; y++) for (let x = 0; x < scale; x++) px[((quiet + r) * scale + y) * w + (quiet + c) * scale + x] = 0;
  }
  return { px, w, h };
}

function decode(enc: ReturnType<typeof encodeCard>, formats: number[]): string {
  const { px, w, h } = bitmapOf(enc);
  const hints = new Map<DecodeHintType, unknown>([[DecodeHintType.POSSIBLE_FORMATS, formats], [DecodeHintType.TRY_HARDER, true]]);
  const reader = new MultiFormatReader();
  reader.setHints(hints);
  return reader.decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(px, w, h)))).getText();
}

const cases: { name: string; format: CardFormat; number: string; zx: number; expect?: string }[] = [
  { name: "EAN-13", format: "ean13", number: "5449000000996", zx: BarcodeFormat.EAN_13 },
  { name: "EAN-13 met spaties", format: "ean13", number: "5449 0000 00996", zx: BarcodeFormat.EAN_13, expect: "5449000000996" },
  { name: "EAN-8", format: "ean8", number: "96385074", zx: BarcodeFormat.EAN_8 },
  { name: "Code 128 (letters + cijfers)", format: "code128", number: "KLANT-4821-xy", zx: BarcodeFormat.CODE_128 },
  { name: "Code 39", format: "code39", number: "ABC-123", zx: BarcodeFormat.CODE_39 },
  { name: "ITF", format: "itf", number: "12345670", zx: BarcodeFormat.ITF },
  { name: "QR", format: "qr", number: "https://voorbeeld.be/kaart/12345?x=1", zx: BarcodeFormat.QR_CODE },
];

for (const c of cases) {
  test(`rondtest: wat we tekenen is leesbaar (${c.name})`, () => {
    const enc = encodeCard(c.number, c.format);
    assert.notEqual(enc.kind, "none");
    assert.equal(decode(enc, [c.zx]), c.expect ?? c.number);
  });
}

test("ongeldig controlecijfer EAN-13 -> terugval op Code 128, nummer blijft gelijk", () => {
  const enc = encodeCard("5449000000997", "ean13");
  assert.equal(enc.kind, "bars");
  if (enc.kind === "bars") { assert.equal(enc.fellBack, true); assert.equal(enc.usedFormat, "code128"); }
  assert.equal(decode(enc, [BarcodeFormat.CODE_128]), "5449000000997");
});

test("'none' en leeg nummer geven geen barcode", () => {
  assert.equal(encodeCard("12345", "none").kind, "none");
  assert.equal(encodeCard("   ", "code128").kind, "none");
});

test("validatie", () => {
  assert.match(validateCard("", "123", "code128")!, /naam/);
  assert.match(validateCard("Colruyt", "", "code128")!, /nummer/);
  assert.match(validateCard("X", "12ab", "ean13")!, /cijfers/);
  assert.equal(validateCard("X", "5449000000996", "ean13"), null);
  assert.equal(validateCard("X", "ongeldig maar voor qr geen probleem", "qr"), null);
  assert.equal(validateCard("X", "alleen tekst", "none"), null);
});

test("cleanNumber", () => {
  assert.equal(cleanNumber(" 54 49-00 ", "ean13"), "544900");
  assert.equal(cleanNumber(" AB 12 ", "code128"), "AB 12");
});

test("zoeken: hoofdletters en accenten maken niet uit, ook in notitie", () => {
  const cards = [{ name: "Delhaize" }, { name: "Colruyt Xtra" }, { name: "Brico", note: "Café-actie" }];
  assert.deepEqual(filterCards(cards, "COL").map((c) => c.name), ["Colruyt Xtra"]);
  assert.deepEqual(filterCards(cards, "cafe").map((c) => c.name), ["Brico"]);
  assert.equal(filterCards(cards, "").length, 3);
  assert.equal(filterCards(cards, "zzz").length, 0);
});

import { fallbackColor, matchStore, suggestStores } from "./cards.ts";
const CATALOG = [
  { name: "Colruyt", aliases: "xtra, colruyt xtra" },
  { name: "Albert Heijn", aliases: "ah, ah bonus" },
  { name: "DA", aliases: "" },
  { name: "Delhaize", aliases: "delhaize le lion, le lion" },
  { name: "H&M", aliases: "h&m, hm" },
  { name: "Krëfel", aliases: "krefel" },
  { name: "Plus", aliases: "" },
];

test("matchStore: alias, hele woorden, accenten, langste wint", () => {
  assert.equal(matchStore(CATALOG, "Colruyt Xtra")?.name, "Colruyt");
  assert.equal(matchStore(CATALOG, "AH Bonus kaart")?.name, "Albert Heijn");
  assert.equal(matchStore(CATALOG, "krefel")?.name, "Krëfel");
  assert.equal(matchStore(CATALOG, "Delhaize Le Lion")?.name, "Delhaize");
  assert.equal(matchStore(CATALOG, "H&M")?.name, "H&M");
  assert.equal(matchStore(CATALOG, "Adam"), null);               // "da" zit enkel als heel woord in een naam
  assert.equal(matchStore(CATALOG, "DA Drogist")?.name, "DA");
  assert.equal(matchStore(CATALOG, "Onbekende winkel"), null);
  assert.equal(matchStore(CATALOG, ""), null);
});

test("suggestStores: begint-met eerst, geen suggesties bij exacte naam of lege invoer", () => {
  assert.deepEqual(suggestStores(CATALOG, "de").map((s) => s.name), ["Delhaize"]);
  assert.deepEqual(suggestStores(CATALOG, "heij").map((s) => s.name), ["Albert Heijn"]);
  assert.deepEqual(suggestStores(CATALOG, "colruyt"), []);
  assert.deepEqual(suggestStores(CATALOG, ""), []);
  assert.ok(suggestStores(CATALOG, "l").length <= 6);
});

test("fallbackColor is stabiel en een geldige hex", () => {
  assert.equal(fallbackColor("Colruyt"), fallbackColor("colruyt "));
  assert.match(fallbackColor("Iets anders"), /^#[0-9a-f]{6}$/);
});

import { readableOn } from "./cards.ts";
test("readableOn: donkere tekst op geel/wit, witte tekst op donker/blauw/rood", () => {
  assert.equal(readableOn("#fff200"), "#111111");
  assert.equal(readableOn("#ffffff"), "#111111");
  assert.equal(readableOn("#0b5aa5"), "#ffffff");
  assert.equal(readableOn("#c8102e"), "#ffffff");
  assert.equal(readableOn("#000000"), "#ffffff");
  assert.equal(readableOn("geen-kleur"), "#ffffff");
});
