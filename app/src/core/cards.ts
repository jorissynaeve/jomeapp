// Pure kaartenlogica (geen React Native): barcode-codering, validatie en zoeken. Getest met node --test.
import JsBarcode from "jsbarcode";
// Bewust enkel de kern van `qrcode` (geen PNG/canvas/fs): werkt zo ook in React Native en in Node-tests.
import { create as createQr } from "qrcode/lib/core/qrcode.js";

export type CardFormat = "ean13" | "ean8" | "upca" | "code128" | "code39" | "itf" | "codabar" | "qr" | "none";

export const FORMATS: { id: CardFormat; label: string }[] = [
  { id: "code128", label: "Code 128" },
  { id: "ean13", label: "EAN-13" },
  { id: "qr", label: "QR-code" },
  { id: "code39", label: "Code 39" },
  { id: "ean8", label: "EAN-8" },
  { id: "upca", label: "UPC-A" },
  { id: "itf", label: "ITF" },
  { id: "codabar", label: "Codabar" },
  { id: "none", label: "Enkel nummer" },
];

export type Encoded =
  | { kind: "bars"; modules: string; usedFormat: CardFormat; fellBack: boolean }
  | { kind: "qr"; size: number; data: ArrayLike<number> }
  | { kind: "none" };

const JSBARCODE_FORMAT: Partial<Record<CardFormat, string>> = {
  ean13: "EAN13", ean8: "EAN8", upca: "UPC", code128: "CODE128", code39: "CODE39", itf: "ITF", codabar: "codabar",
};
const NUMERIC: CardFormat[] = ["ean13", "ean8", "upca", "itf"];

/** Spaties en streepjes weg bij numerieke formaten (mensen typen "5412 3456 7890"). */
export function cleanNumber(raw: string, format: CardFormat): string {
  const t = raw.trim();
  return NUMERIC.includes(format) ? t.replace(/[\s-]/g, "") : t;
}

function tryBars(text: string, format: CardFormat): string | null {
  const o: { encodings?: { data: string }[] } = {};
  try {
    JsBarcode(o, text, { format: JSBARCODE_FORMAT[format] });
  } catch {
    return null;
  }
  return o.encodings ? o.encodings.map((e) => e.data).join("") : null;
}

/** Codeer een kaart. Ongeldig voor het gekozen type (bv. fout controlecijfer)? Dan Code 128 als terugval, zodat de kaart bruikbaar blijft. */
export function encodeCard(rawNumber: string, format: CardFormat): Encoded {
  const text = cleanNumber(rawNumber, format);
  if (!text || format === "none") return { kind: "none" };
  if (format === "qr") {
    const q = createQr(text, { errorCorrectionLevel: "M" });
    return { kind: "qr", size: q.modules.size, data: q.modules.data };
  }
  const direct = tryBars(text, format);
  if (direct) return { kind: "bars", modules: direct, usedFormat: format, fellBack: false };
  const fallback = format === "code128" ? null : tryBars(text, "code128");
  if (fallback) return { kind: "bars", modules: fallback, usedFormat: "code128", fellBack: true };
  return { kind: "none" };
}

/** Meldingtekst of null als alles in orde is. */
export function validateCard(name: string, rawNumber: string, format: CardFormat): string | null {
  if (!name.trim()) return "Geef de kaart een naam.";
  if (!rawNumber.trim()) return "Vul het nummer van de kaart in (of scan de barcode).";
  if (format === "none" || format === "qr") return null;
  const text = cleanNumber(rawNumber, format);
  if (NUMERIC.includes(format) && !/^\d+$/.test(text)) return "Dit type bevat enkel cijfers.";
  if (!tryBars(text, format) && !tryBars(text, "code128")) return "Dit nummer kan niet als barcode getoond worden.";
  return null;
}

// ---- zoeken -----------------------------------------------------------------------------------
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function filterCards<T>(cards: T[], query: string): T[] {
  const q = norm(query);
  if (!q) return cards;
  return cards.filter((c) => {
    const { name, note } = c as { name?: unknown; note?: unknown };
    return norm(String(name ?? "")).includes(q) || norm(String(note ?? "")).includes(q);
  });
}
