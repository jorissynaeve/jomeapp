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

// ---- winkelcatalogus ---------------------------------------------------------------------------
type StoreLike = { name?: unknown; aliases?: unknown; [k: string]: unknown };
const tokens = (s: string) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);
const containsRun = (hay: string[], needle: string[]) => {
  for (let i = 0; i + needle.length <= hay.length; i++) if (needle.every((t, j) => hay[i + j] === t)) return true;
  return false;
};
const keysOf = (s: StoreLike) => [String(s.name ?? ""), ...String(s.aliases ?? "").split(",")].map((k) => k.trim()).filter(Boolean);

/**
 * Welke winkel hoort bij een kaartnaam? "Colruyt Xtra" -> Colruyt, "AH Bonus" -> Albert Heijn.
 * Matcht op hele woorden (zodat "DA" niet in "Adam" zit); bij meerdere treffers wint de langste.
 */
export function matchStore<T extends StoreLike>(stores: T[], cardName: string): T | null {
  const hay = tokens(cardName);
  if (!hay.length) return null;
  let best: T | null = null, bestLen = 0;
  for (const s of stores) {
    for (const k of keysOf(s)) {
      const kt = tokens(k);
      if (kt.length && containsRun(hay, kt) && kt.join("").length > bestLen) { best = s; bestLen = kt.join("").length; }
    }
  }
  return best;
}

/** Suggesties tijdens het typen van een naam: begint-met eerst, daarna bevat; niet als de naam al exact klopt. */
export function suggestStores<T extends StoreLike>(stores: T[], typed: string, limit = 6): T[] {
  const q = norm(typed);
  if (!q) return [];
  const scored: { s: T; rank: number }[] = [];
  for (const s of stores) {
    const names = keysOf(s).map(norm);
    if (norm(String(s.name ?? "")) === q) return [];
    const rank = names.some((n) => n.startsWith(q)) ? 0 : names.some((n) => n.includes(q)) ? 1 : -1;
    if (rank >= 0) scored.push({ s, rank });
  }
  return scored.sort((a, b) => a.rank - b.rank || String(a.s.name).localeCompare(String(b.s.name))).slice(0, limit).map((x) => x.s);
}

const FALLBACK_COLORS = ["#e8590c", "#c8102e", "#0b5aa5", "#b88700", "#2b6cb0", "#0d9bbf", "#6f42c1", "#1a7f5a", "#d63384", "#495057"];
/** Vaste kleur per naam, voor kaarten zonder gekozen kleur en zonder winkel in de catalogus. */
export function fallbackColor(name: string): string {
  let h = 0;
  for (const ch of norm(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FALLBACK_COLORS[h % FALLBACK_COLORS.length];
}

/** Zwart of wit als leesbare tekstkleur op een achtergrondkleur (WCAG-relatieve helderheid). */
export function readableOn(hex: string): "#111111" | "#ffffff" {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "#ffffff";
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.4 ? "#111111" : "#ffffff";
}
