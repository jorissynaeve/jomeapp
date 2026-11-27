// Aantal bij een item. Opgeslagen als tekst (zodat ook "500 g" kan); gewone getallen krijgen min/plus-knoppen.
// Leeg = geen aantal getoond (voor de gebruiker "1").

/** Zijn de min/plus-knoppen zinvol? Enkel voor leeg of een gewoon getal (niet voor "500 g"). */
export const canStep = (qty: string): boolean => /^\s*\d*\s*$/.test(qty);

/** Eén meer of minder. Bij 2 -> 1 wordt het aantal weer leeg. Niet-numerieke tekst blijft ongemoeid. Maximum 999. */
export function stepQty(qty: string, delta: 1 | -1): string {
  if (!canStep(qty)) return qty;
  const current = Math.max(1, parseInt(qty.trim() || "1", 10) || 1);
  const next = Math.min(999, current + delta);
  return next <= 1 ? "" : String(next);
}
