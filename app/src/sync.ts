import NetInfo from "@react-native-community/netinfo";
import { AppState } from "react-native";
import { ClientResponseError } from "pocketbase";
import { ack, enqueue, mergeRemote, newId, removeRemote, touchRecent, type CollectionName, type Rec } from "./core/model";
import { API_URL, pb } from "./pb";
import { getSnapshot, resetAll, setData, setFlags } from "./store";

/** Door gebruikers bewerkbaar (incrementeel ophalen via cursor) */
const COLLECTIONS: CollectionName[] = ["lists", "items", "cards"];
/** Enkel-lezen catalogus (klein: volledig ophalen, zeldzaam) */
const STORES_REFRESH_MS = 10 * 60 * 1000;

// ---- lokale acties (altijd direct, ook offline) ----------------------------------------------
const household = () => String(pb.authStore.record?.household ?? "");
const me = () => String(pb.authStore.record?.id ?? "");

function mutate(collection: CollectionName, op: "create" | "update", recordId: string, data: Record<string, unknown>) {
  setData((s) => enqueue(s, { collection, recordId, op, data }));
  void flush();
}

export const addList = (name: string) => {
  const id = newId();
  mutate("lists", "create", id, { household: household(), name: name.trim(), deleted: false });
  return id;
};
export const deleteList = (id: string) => mutate("lists", "update", id, { deleted: true });

export const addItem = (listId: string, name: string, qty = "") =>
  mutate("items", "create", newId(), {
    household: household(), list: listId, name: name.trim(), qty, checked: false, deleted: false,
  });
export const toggleItem = (id: string, checked: boolean) =>
  mutate("items", "update", id, { checked, checked_by: checked ? me() : "" });
/** Tekst en/of aantal van een item aanpassen (werkt ook offline). */
export const updateItem = (id: string, name: string, qty: string) =>
  mutate("items", "update", id, { name: name.trim(), qty: qty.trim() });
export const deleteItem = (id: string) => mutate("items", "update", id, { deleted: true });
export const clearChecked = (listId: string) => {
  for (const i of Object.values(getSnapshot().data.items)) {
    if (i.list === listId && i.checked && !i.deleted) deleteItem(i.id);
  }
};

// ---- klantenkaarten ----------------------------------------------------------------------------
export interface CardInput { name: string; number: string; format: string; color?: string; note?: string }

export const addCard = (c: CardInput) => {
  const id = newId();
  mutate("cards", "create", id, { household: household(), ...c, name: c.name.trim(), number: c.number.trim(), deleted: false });
  return id;
};
export const updateCard = (id: string, c: CardInput) =>
  mutate("cards", "update", id, { ...c, name: c.name.trim(), number: c.number.trim() });
export const deleteCard = (id: string) => mutate("cards", "update", id, { deleted: true });

/** Eigen logo bij een kaart: een bestandsupload kan niet via de offline-wachtrij, dus enkel met verbinding. */
async function updateCardFile(id: string, data: FormData | { logo: null }) {
  await flush();
  if (getSnapshot().data.outbox.some((o) => o.collection === "cards" && o.recordId === id)) {
    throw new Error("De kaart is nog niet gesynchroniseerd. Probeer het zo opnieuw, met verbinding.");
  }
  try {
    const rec = await pb.collection("cards").update(id, data);
    setData((s) => mergeRemote(s, "cards", rec as unknown as Rec));
  } catch (e) {
    throw new Error(e instanceof ClientResponseError && e.status === 0 ? "Geen verbinding." : "Het logo kon niet bewaard worden.");
  }
}
export function uploadCardLogo(id: string, blob: Blob) {
  const form = new FormData();
  form.set("logo", blob, "logo.png");
  return updateCardFile(id, form);
}
export const removeCardLogo = (id: string) => updateCardFile(id, { logo: null });

/** Kaart geopend aan de kassa: onthouden voor "laatst gebruikt" (enkel op dit toestel). */
export const markCardUsed = (id: string) => setData((s) => touchRecent(s, id));

// ---- outbox leegmaken -----------------------------------------------------------------------
let flushing = false;
let flushAgain = false;

export async function flush() {
  if (!pb.authStore.isValid) return;
  if (flushing) { flushAgain = true; return; }
  flushing = true;
  try {
    do {
      flushAgain = false;
      for (;;) {
        const head = getSnapshot().data.outbox[0];
        if (!head) break;
        setData((s) => ({ ...s, outbox: s.outbox.map((o, i) => (i === 0 ? { ...o, sending: true } : o)) }));
        try {
          const col = pb.collection(head.collection);
          const rec = head.op === "create"
            ? await col.create({ id: head.recordId, ...head.data })
            : await col.update(head.recordId, head.data);
          setData((s) => mergeRemote(ack(s, head.id), head.collection, rec as unknown as Rec));
          setFlags({ offline: false });
        } catch (e) {
          setData((s) => ({ ...s, outbox: s.outbox.map((o) => (o.id === head.id ? { ...o, sending: false } : o)) }));
          const verdict = classify(e, head.op);
          if (verdict === "done") { setData((s) => ack(s, head.id)); continue; }
          if (verdict === "drop") { console.warn("mutatie genegeerd door server", head, e); setData((s) => ack(s, head.id)); continue; }
          if (verdict === "login") setFlags({ needsLogin: true });
          else setFlags({ offline: true });
          return; // later opnieuw proberen
        }
      }
    } while (flushAgain);
  } finally {
    flushing = false;
  }
}

/** Wat doen we met een mislukte mutatie? */
function classify(e: unknown, op: "create" | "update"): "done" | "drop" | "retry" | "login" {
  if (!(e instanceof ClientResponseError)) return "retry";
  if (e.status === 0) return "retry";                         // netwerk
  if (e.status === 401) return "login";
  if (e.status >= 500 || e.status === 429) return "retry";
  // create met een id dat al bestaat = onze vorige poging was al aangekomen (antwoord ging verloren) -> geslaagd
  if (op === "create" && e.status === 400 && (e.response as any)?.data?.id?.code === "validation_not_unique") return "done";
  return "drop";                                              // 400/403/404: heeft geen zin om te blijven proberen
}

// ---- ophalen van wijzigingen ----------------------------------------------------------------
let pulling = false;
export async function pull() {
  if (!pb.authStore.isValid || pulling) return;
  pulling = true;
  setFlags({ syncing: true });
  try {
    for (const c of COLLECTIONS) {
      const since = getSnapshot().data.cursors[c];
      const filter = since ? `updated >= "${since}"` : "";
      const recs = await pb.collection(c).getFullList({ filter, sort: "updated", batch: 200 });
      setData((s) => recs.reduce((acc, r) => mergeRemote(acc, c, r as unknown as Rec), s));
    }
    await pullStores();
    setFlags({ offline: false });
  } catch (e) {
    if (e instanceof ClientResponseError && e.status === 401) setFlags({ needsLogin: true });
    else setFlags({ offline: true });
  } finally {
    pulling = false;
    setFlags({ syncing: false });
  }
}

let storesFetchedAt = 0;
/** Catalogus volledig vervangen (zo verdwijnen door de beheerder verwijderde winkels ook lokaal). */
async function pullStores(force = false) {
  const empty = Object.keys(getSnapshot().data.stores ?? {}).length === 0;
  if (!force && !empty && Date.now() - storesFetchedAt < STORES_REFRESH_MS) return;
  const recs = await pb.collection("stores").getFullList({ sort: "name", batch: 200 });
  storesFetchedAt = Date.now();
  setData((s) => ({ ...s, stores: Object.fromEntries(recs.map((r) => [r.id, r as unknown as Rec])) }));
}

export const syncNow = async () => { await flush(); await pull(); };

// ---- levenscyclus ---------------------------------------------------------------------------
let stopFns: Array<() => void> = [];

export async function startSync() {
  stopSync();
  void syncNow();

  for (const c of COLLECTIONS) {
    pb.collection(c)
      .subscribe("*", (e) => {
        setData((s) => (e.action === "delete" ? removeRemote(s, c, e.record.id) : mergeRemote(s, c, e.record as unknown as Rec)));
      })
      .then((unsub) => stopFns.push(unsub))
      .catch(() => setFlags({ offline: true }));
  }

  const timer = setInterval(() => void syncNow(), 30_000); // vangnet naast realtime
  stopFns.push(() => clearInterval(timer));
  const appSub = AppState.addEventListener("change", (st) => { if (st === "active") void syncNow(); });
  stopFns.push(() => appSub.remove());
  const netUnsub = NetInfo.addEventListener((n) => { if (n.isConnected) void syncNow(); });
  stopFns.push(netUnsub);
}

export function stopSync() {
  stopFns.forEach((f) => { try { f(); } catch { /* ignore */ } });
  stopFns = [];
}

export async function login(email: string, password: string) {
  await pb.collection("users").authWithPassword(email.trim(), password);
  if (!pb.authStore.record?.household) {
    pb.authStore.clear();
    throw new Error("Dit account is nog aan geen huishouden gekoppeld.");
  }
  setFlags({ needsLogin: false });
}

/** Uitnodiging inwisselen: de server maakt het account aan, daarna meteen aanmelden. */
export async function join(code: string, password: string, name: string) {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/jome/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, password, name }),
    });
  } catch {
    throw new Error("Geen verbinding met de server.");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.message || "De uitnodiging kon niet gebruikt worden.");
  await login(String(json.email), password);
}

export async function logout() {
  stopSync();
  pb.authStore.clear();
  await resetAll(); // geen gezinsdata achterlaten op een afgemeld toestel
}
