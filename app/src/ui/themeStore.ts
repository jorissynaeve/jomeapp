import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

export type ThemeMode = "dark" | "light" | "system";
const KEY = "jome_theme_v1";
const ORDER: ThemeMode[] = ["dark", "light", "system"];

let mode: ThemeMode = "dark"; // standaard donker (layout C)
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

AsyncStorage.getItem(KEY)
  .then((v) => { if (v === "dark" || v === "light" || v === "system") { mode = v; emit(); } })
  .catch(() => {});

export const useThemeMode = (): ThemeMode =>
  useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => mode, () => mode);

export function cycleThemeMode() {
  mode = ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length];
  AsyncStorage.setItem(KEY, mode).catch(() => {});
  emit();
}
export const THEME_LABEL: Record<ThemeMode, string> = { dark: "Donker", light: "Licht", system: "Automatisch" };
