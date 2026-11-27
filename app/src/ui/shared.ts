import { useMemo } from "react";
import { Alert, Platform, StyleSheet, useColorScheme } from "react-native";
import { useThemeMode } from "./themeStore";

export function confirm(title: string, message: string, onYes: () => void) {
  if (Platform.OS === "web") {
    if ((globalThis as any).confirm?.(`${title}\n${message}`)) onYes();
  } else {
    Alert.alert(title, message, [{ text: "Annuleer", style: "cancel" }, { text: "Verwijder", style: "destructive", onPress: onYes }]);
  }
}

export function useTheme() {
  const system = useColorScheme();
  const mode = useThemeMode();
  const dark = mode === "system" ? system === "dark" : mode === "dark";
  return useMemo(
    () =>
      dark
        ? {
            dark, bg: "#0f1720", card: "#16212d", text: "#eef2f6", sub: "#8fa0b2", line: "#243446",
            accent: "#1a7f5a", link: "#34d399", warn: "#b45309", danger: "#f87171", tile: "#16212d",
          }
        : {
            dark, bg: "#f5f6f8", card: "#ffffff", text: "#14181d", sub: "#5f6b76", line: "#e1e5ea",
            accent: "#1a7f5a", link: "#1a7f5a", warn: "#b45309", danger: "#c0392b", tile: "#ffffff",
          },
    [dark],
  );
}
export type Theme = ReturnType<typeof useTheme>;

export const s = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, alignItems: "stretch", justifyContent: "center" },
  h1: { fontSize: 28, fontWeight: "700", marginVertical: 12 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, height: 52, fontSize: 17, marginBottom: 12 },
  btn: { height: 52, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  btnSq: { width: 52, height: 52, borderRadius: 12, alignItems: "center", justifyContent: "center", marginLeft: 8 },
  btnText: { color: "#fff", fontSize: 18, fontWeight: "600" },
  addRow: { flexDirection: "row", marginBottom: 12 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  row: { flexDirection: "row", alignItems: "center", minHeight: 58, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, marginBottom: 8, justifyContent: "space-between" },
  row0: { flexDirection: "row", alignItems: "center", minHeight: 58 },
  rowText: { fontSize: 18, flexShrink: 1 },
  check: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, marginRight: 14, alignItems: "center", justifyContent: "center" },
  banner: { paddingVertical: 8, paddingHorizontal: 16 },
  bannerText: { color: "#fff", fontSize: 13 },
});
