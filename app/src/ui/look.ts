import { fallbackColor, matchStore } from "../core/cards";
import type { Rec } from "../core/model";
import { fileUrl } from "../pb";

export interface CardLook {
  /** URL van het te tonen logo, of null (dan een gekleurde letter) */
  uri: string | null;
  /** Achtergrondkleur van de kaarttegel */
  color: string;
  source: "own" | "store" | "none";
  store: Rec | null;
}

/**
 * Hoe ziet een kaart eruit? Volgorde van het logo:
 *   1. een eigen logo dat bij de kaart is opgeladen,
 *   2. het logo van de winkel uit de catalogus (op naam gevonden),
 *   3. geen logo -> een gekleurde letter.
 * Kleur: de door de gebruiker gekozen kleur, anders die van de winkel (uit het logo afgeleid), anders een vaste kleur per naam.
 */
export function cardLook(card: Rec, stores: Rec[], thumb = "256x256"): CardLook {
  const name = String(card.name ?? "");
  const chosen = String(card.color ?? "");
  const store = matchStore(stores, name) as Rec | null;
  if (card.logo) {
    return { uri: fileUrl("cards", card.id, String(card.logo), thumb), color: chosen || String(store?.color || "") || fallbackColor(name), source: "own", store };
  }
  if (store?.logo) {
    return { uri: fileUrl("stores", store.id, String(store.logo), thumb), color: chosen || String(store.color || "") || fallbackColor(name), source: "store", store };
  }
  return { uri: null, color: chosen || fallbackColor(name), source: "none", store };
}
