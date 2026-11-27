import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { emptyState, type State } from "./core/model";

const STATE_KEY = "jome_state_v1";

export interface Snapshot {
  data: State;
  hydrated: boolean;
  syncing: boolean;
  /** laatste sync-poging mislukte door netwerk/server */
  offline: boolean;
  /** server zegt dat de sessie niet meer geldig is */
  needsLogin: boolean;
}

let snap: Snapshot = { data: emptyState(), hydrated: false, syncing: false, offline: false, needsLogin: false };
const listeners = new Set<() => void>();
let persistTimer: ReturnType<typeof setTimeout> | undefined;

export const getSnapshot = () => snap;
export const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const useStore = (): Snapshot => useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

function emit(next: Snapshot, persist: boolean) {
  snap = next;
  listeners.forEach((l) => l());
  if (persist) {
    clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      AsyncStorage.setItem(STATE_KEY, JSON.stringify(snap.data)).catch(() => {});
    }, 250);
  }
}

export const setData = (fn: (s: State) => State) => emit({ ...snap, data: fn(snap.data) }, true);
export const setFlags = (flags: Partial<Omit<Snapshot, "data">>) => emit({ ...snap, ...flags }, false);

export async function hydrate() {
  try {
    const raw = await AsyncStorage.getItem(STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as State;
      // een mutatie die bij het afsluiten 'onderweg' was, opnieuw proberen (server is idempotent voor create)
      parsed.outbox = (parsed.outbox ?? []).map((m) => ({ ...m, sending: false }));
      snap = { ...snap, data: { ...emptyState(), ...parsed } };
    }
  } catch {
    /* corrupte opslag: begin met lege staat, de server heeft de waarheid */
  }
  emit({ ...snap, hydrated: true }, false);
}

export async function resetAll() {
  await AsyncStorage.removeItem(STATE_KEY);
  emit({ ...snap, data: emptyState(), offline: false, needsLogin: false }, false);
}
