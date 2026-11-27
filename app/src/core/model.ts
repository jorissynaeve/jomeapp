// Pure, platform-onafhankelijke logica (geen React Native imports) zodat ze met `node --test` getest kan worden.

export type CollectionName = "lists" | "items" | "cards";
export type Rec = { id: string; updated?: string; deleted?: boolean; [k: string]: unknown };

export interface Mutation {
  id: string;
  collection: CollectionName;
  recordId: string;
  op: "create" | "update";
  data: Record<string, unknown>;
  /** true zodra deze mutatie naar de server onderweg is; dan mag er niets meer in samengevoegd worden */
  sending?: boolean;
}

export interface State {
  lists: Record<string, Rec>;
  items: Record<string, Rec>;
  cards: Record<string, Rec>;
  outbox: Mutation[];
  lastSync: string | null;
}

export const emptyState = (): State => ({ lists: {}, items: {}, cards: {}, outbox: [], lastSync: null });

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
/** PocketBase-id: 15 tekens [a-z0-9]. Client-gegenereerd zodat aanmaken offline en idempotent kan. */
export function newId(rand: () => number = Math.random): string {
  let s = "";
  for (let i = 0; i < 15; i++) s += ALPHABET[Math.floor(rand() * ALPHABET.length)];
  return s;
}

/** Lokale wijziging toepassen + in de outbox zetten (met samenvoegen van opeenvolgende updates op hetzelfde record). */
export function enqueue(state: State, m: Omit<Mutation, "id">, mutationId: string = newId()): State {
  const table = { ...state[m.collection] };
  if (m.op === "create") {
    table[m.recordId] = { id: m.recordId, ...m.data };
  } else if (table[m.recordId]) {
    table[m.recordId] = { ...table[m.recordId], ...m.data };
  }

  let outbox = state.outbox;
  const idx = outbox.findIndex(
    (o) => o.collection === m.collection && o.recordId === m.recordId && !o.sending,
  );
  if (m.op === "update" && idx !== -1) {
    outbox = outbox.map((o, i) => (i === idx ? { ...o, data: { ...o.data, ...m.data } } : o));
  } else {
    outbox = [...outbox, { ...m, id: mutationId }];
  }
  return { ...state, [m.collection]: table, outbox };
}

export function ack(state: State, mutationId: string): State {
  return { ...state, outbox: state.outbox.filter((o) => o.id !== mutationId) };
}

/** Serverversie van een record binnenhalen; nog niet verzonden lokale wijzigingen blijven bovenop liggen. */
export function mergeRemote(state: State, collection: CollectionName, rec: Rec): State {
  let merged: Rec = { ...state[collection][rec.id], ...rec };
  for (const o of state.outbox) {
    if (o.collection === collection && o.recordId === rec.id) merged = { ...merged, ...o.data };
  }
  const lastSync =
    rec.updated && (!state.lastSync || rec.updated > state.lastSync) ? rec.updated : state.lastSync;
  return { ...state, [collection]: { ...state[collection], [rec.id]: merged }, lastSync };
}

export function removeRemote(state: State, collection: CollectionName, id: string): State {
  const table = { ...state[collection] };
  delete table[id];
  return { ...state, [collection]: table };
}

// ---- selectors ------------------------------------------------------------
const byName = (a: Rec, b: Rec) => String(a.name ?? "").localeCompare(String(b.name ?? ""), "nl");
const bySort = (a: Rec, b: Rec) =>
  Number(a.sort ?? 0) - Number(b.sort ?? 0) || String(a.created ?? a.id).localeCompare(String(b.created ?? b.id));

export const visibleLists = (s: State): Rec[] =>
  Object.values(s.lists)
    .filter((l) => !l.deleted)
    .sort((a, b) => bySort(a, b) || byName(a, b));

export const itemsOfList = (s: State, listId: string): Rec[] =>
  Object.values(s.items).filter((i) => i.list === listId && !i.deleted);

export const openCount = (s: State, listId: string): number =>
  itemsOfList(s, listId).filter((i) => !i.checked).length;

export const sortedItems = (s: State, listId: string): { open: Rec[]; done: Rec[] } => {
  const all = itemsOfList(s, listId);
  return {
    open: all.filter((i) => !i.checked).sort((a, b) => bySort(a, b) || byName(a, b)),
    done: all.filter((i) => i.checked).sort(byName),
  };
};

export const visibleCards = (s: State): Rec[] =>
  Object.values(s.cards ?? {})
    .filter((c) => !c.deleted)
    .sort(byName);
