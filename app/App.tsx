import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  ActivityIndicator, Alert, BackHandler, FlatList, KeyboardAvoidingView, Platform, Pressable,
  SafeAreaView, StyleSheet, Text, TextInput, View, useColorScheme,
} from "react-native";
import { openCount, sortedItems, visibleLists, type Rec } from "./src/core/model";
import { pb } from "./src/pb";
import { getSnapshot, hydrate, subscribe, useStore } from "./src/store";
import {
  addItem, addList, clearChecked, deleteItem, deleteList, join, login, logout, startSync, stopSync, syncNow, toggleItem,
} from "./src/sync";

// ---- helpers ---------------------------------------------------------------------------------
function useAuthValid(): boolean {
  return useSyncExternalStore(
    (cb) => pb.authStore.onChange(cb),
    () => pb.authStore.isValid,
    () => pb.authStore.isValid,
  );
}

function confirm(title: string, message: string, onYes: () => void) {
  if (Platform.OS === "web") {
    if ((globalThis as any).confirm?.(`${title}\n${message}`)) onYes();
  } else {
    Alert.alert(title, message, [{ text: "Annuleer", style: "cancel" }, { text: "Verwijder", style: "destructive", onPress: onYes }]);
  }
}

function useTheme() {
  const dark = useColorScheme() === "dark";
  return useMemo(
    () => ({
      bg: dark ? "#111418" : "#f5f6f8",
      card: dark ? "#1c2128" : "#ffffff",
      text: dark ? "#e8eaed" : "#14181d",
      sub: dark ? "#9aa4af" : "#5f6b76",
      line: dark ? "#2b323b" : "#e1e5ea",
      accent: "#1a7f5a",
      warn: "#b45309",
      danger: "#c0392b",
    }),
    [dark],
  );
}
type Theme = ReturnType<typeof useTheme>;

// ---- root ------------------------------------------------------------------------------------
export default function App() {
  const t = useTheme();
  const { hydrated, needsLogin } = useStore();
  const authed = useAuthValid();

  useEffect(() => { void hydrate(); }, []);
  useEffect(() => {
    if (hydrated && authed) { void startSync(); return () => stopSync(); }
  }, [hydrated, authed]);

  return (
    <SafeAreaView style={[s.fill, { backgroundColor: t.bg }]}>
      <StatusBar style={t.bg === "#111418" ? "light" : "dark"} />
      {!hydrated ? (
        <View style={s.center}><ActivityIndicator /></View>
      ) : !authed || needsLogin ? (
        <LoginScreen t={t} />
      ) : (
        <Main t={t} />
      )}
    </SafeAreaView>
  );
}

// ---- login -----------------------------------------------------------------------------------
/** Web: de uitnodigingscode uit de link (?invite=...). Op de Android-app plak je de code of de hele link zelf. */
function inviteFromUrl(): string {
  if (Platform.OS !== "web") return "";
  try { return new URLSearchParams((globalThis as any).location?.search ?? "").get("invite") ?? ""; } catch { return ""; }
}
/** Accepteert een kale code of een volledige uitnodigingslink. */
function extractCode(input: string): string {
  const m = input.match(/[?&]invite=([A-Za-z0-9]+)/);
  return (m ? m[1] : input).trim();
}

function LoginScreen({ t }: { t: Theme }) {
  const [code, setCode] = useState(inviteFromUrl());
  const [mode, setMode] = useState<"login" | "join">(code ? "join" : "login");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const field = [s.input, { backgroundColor: t.card, color: t.text, borderColor: t.line }];

  const submit = async () => {
    setErr("");
    if (mode === "join") {
      if (pw.length < 8) return setErr("Het wachtwoord moet minstens 8 tekens hebben.");
      if (pw !== pw2) return setErr("De twee wachtwoorden zijn niet gelijk.");
    }
    setBusy(true);
    try {
      if (mode === "join") {
        await join(extractCode(code), pw, name.trim());
        // code uit het adres halen zodat een herlaad niet opnieuw het uitnodigingsscherm toont
        if (Platform.OS === "web") (globalThis as any).history?.replaceState(null, "", (globalThis as any).location.pathname);
      } else {
        await login(email, pw);
      }
    } catch (e: any) {
      setErr(e?.status === 400 ? "E-mail of wachtwoord klopt niet." : e?.message ?? "Mislukt (geen verbinding?).");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[s.center, { padding: 24 }]}>
      <Text style={[s.h1, { color: t.text }]}>JomeApp</Text>
      {mode === "join" ? (
        <>
          <Text style={{ color: t.sub, marginBottom: 12 }}>Welkom! Kies je naam en een wachtwoord om je account te maken.</Text>
          {!inviteFromUrl() && (
            <TextInput style={field} placeholder="Uitnodigingscode of -link" placeholderTextColor={t.sub} autoCapitalize="none" value={code} onChangeText={setCode} />
          )}
          <TextInput style={field} placeholder="Je naam" placeholderTextColor={t.sub} value={name} onChangeText={setName} />
          <TextInput style={field} placeholder="Wachtwoord (minstens 8 tekens)" placeholderTextColor={t.sub} secureTextEntry value={pw} onChangeText={setPw} />
          <TextInput style={field} placeholder="Wachtwoord nogmaals" placeholderTextColor={t.sub} secureTextEntry value={pw2} onChangeText={setPw2} onSubmitEditing={submit} />
        </>
      ) : (
        <>
          <TextInput style={field} placeholder="E-mail" placeholderTextColor={t.sub} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
          <TextInput style={field} placeholder="Wachtwoord" placeholderTextColor={t.sub} secureTextEntry value={pw} onChangeText={setPw} onSubmitEditing={submit} />
        </>
      )}
      {!!err && <Text style={{ color: t.danger, marginBottom: 8 }}>{err}</Text>}
      <Pressable style={[s.btn, { backgroundColor: t.accent }]} onPress={submit} disabled={busy}>
        <Text style={s.btnText}>{busy ? "Bezig…" : mode === "join" ? "Account maken" : "Aanmelden"}</Text>
      </Pressable>
      <Pressable style={{ marginTop: 16, alignItems: "center" }} onPress={() => { setErr(""); setPw(""); setPw2(""); setMode(mode === "join" ? "login" : "join"); }}>
        <Text style={{ color: t.accent }}>{mode === "join" ? "Ik heb al een account" : "Ik heb een uitnodiging"}</Text>
      </Pressable>
    </View>
  );
}

// ---- hoofd: lijsten of detail ------------------------------------------------------------------
function Main({ t }: { t: Theme }) {
  const [listId, setListId] = useState<string | null>(null);

  useEffect(() => {
    if (!listId) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { setListId(null); return true; });
    return () => sub.remove();
  }, [listId]);

  return (
    <View style={s.fill}>
      <SyncBanner t={t} />
      {listId ? <ListScreen t={t} listId={listId} onBack={() => setListId(null)} /> : <ListsScreen t={t} onOpen={setListId} />}
    </View>
  );
}

function SyncBanner({ t }: { t: Theme }) {
  const { data, offline, syncing } = useStore();
  const pending = data.outbox.length;
  if (!offline && pending === 0) return syncing ? <View style={{ height: 3, backgroundColor: t.accent, opacity: 0.4 }} /> : null;
  return (
    <Pressable onPress={() => void syncNow()} style={[s.banner, { backgroundColor: t.warn }]}>
      <Text style={s.bannerText}>
        {offline ? "Geen verbinding" : "Synchroniseren…"}
        {pending > 0 ? ` – ${pending} wijziging${pending === 1 ? "" : "en"} wacht${pending === 1 ? "" : "en"} · tik om opnieuw te proberen` : ""}
      </Text>
    </Pressable>
  );
}

// ---- lijsten -------------------------------------------------------------------------------------
function ListsScreen({ t, onOpen }: { t: Theme; onOpen: (id: string) => void }) {
  const { data } = useStore();
  const lists = useMemo(() => visibleLists(data), [data]);
  const [name, setName] = useState("");

  const add = () => {
    if (!name.trim()) return;
    const id = addList(name);
    setName("");
    onOpen(id);
  };

  return (
    <View style={[s.fill, { padding: 16 }]}>
      <View style={s.rowBetween}>
        <Text style={[s.h1, { color: t.text }]}>Lijsten</Text>
        <Pressable onPress={() => confirm("Afmelden", "Lokale gegevens op dit toestel worden gewist.", () => void logout())}>
          <Text style={{ color: t.sub }}>Afmelden</Text>
        </Pressable>
      </View>
      <View style={s.addRow}>
        <TextInput
          style={[s.input, s.fill, { backgroundColor: t.card, color: t.text, borderColor: t.line, marginBottom: 0 }]}
          placeholder="Nieuwe lijst (bv. Colruyt)" placeholderTextColor={t.sub}
          value={name} onChangeText={setName} onSubmitEditing={add}
        />
        <Pressable style={[s.btnSq, { backgroundColor: t.accent }]} onPress={add}><Text style={s.btnText}>+</Text></Pressable>
      </View>
      <FlatList
        data={lists}
        keyExtractor={(l) => l.id}
        ListEmptyComponent={<Text style={{ color: t.sub, marginTop: 24 }}>Nog geen lijsten. Maak er hierboven een.</Text>}
        renderItem={({ item }) => (
          <Pressable
            style={[s.row, { backgroundColor: t.card, borderColor: t.line }]}
            onPress={() => onOpen(item.id)}
            onLongPress={() => confirm("Lijst verwijderen", `“${item.name}” verwijderen?`, () => deleteList(item.id))}
          >
            <Text style={[s.rowText, { color: t.text }]}>{String(item.name)}</Text>
            <Text style={{ color: t.sub }}>{openCount(data, item.id)}</Text>
          </Pressable>
        )}
      />
      <Text style={{ color: t.sub, fontSize: 12, marginTop: 8 }}>Tip: houd een lijst ingedrukt om ze te verwijderen.</Text>
    </View>
  );
}

// ---- items in een lijst ------------------------------------------------------------------------------
function ListScreen({ t, listId, onBack }: { t: Theme; listId: string; onBack: () => void }) {
  const { data } = useStore();
  const list = data.lists[listId];
  const { open, done } = useMemo(() => sortedItems(data, listId), [data, listId]);
  const [text, setText] = useState("");

  const add = () => {
    if (!text.trim()) return;
    addItem(listId, text);
    setText("");
  };

  const rows: Array<Rec | { header: string }> = [...open, ...(done.length ? [{ header: `Afgevinkt (${done.length})` }, ...done] : [])];

  return (
    <KeyboardAvoidingView style={[s.fill, { padding: 16 }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={s.rowBetween}>
        <Pressable onPress={onBack} hitSlop={12}><Text style={{ color: t.accent, fontSize: 16 }}>‹ Lijsten</Text></Pressable>
        {done.length > 0 && (
          <Pressable onPress={() => confirm("Afgevinkte wissen", `${done.length} afgevinkte items verwijderen?`, () => clearChecked(listId))}>
            <Text style={{ color: t.sub }}>Afgevinkte wissen</Text>
          </Pressable>
        )}
      </View>
      <Text style={[s.h1, { color: t.text }]}>{String(list?.name ?? "")}</Text>

      <View style={s.addRow}>
        <TextInput
          style={[s.input, s.fill, { backgroundColor: t.card, color: t.text, borderColor: t.line, marginBottom: 0 }]}
          placeholder="Toevoegen…" placeholderTextColor={t.sub}
          value={text} onChangeText={setText} onSubmitEditing={add} blurOnSubmit={false} autoCapitalize="sentences"
        />
        <Pressable style={[s.btnSq, { backgroundColor: t.accent }]} onPress={add}><Text style={s.btnText}>+</Text></Pressable>
      </View>

      <FlatList
        data={rows}
        keyExtractor={(r, i) => ("header" in r ? `h${i}` : r.id)}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={{ color: t.sub, marginTop: 24 }}>Lijst is leeg.</Text>}
        renderItem={({ item }) =>
          "header" in item ? (
            <Text style={{ color: t.sub, marginTop: 16, marginBottom: 4 }}>{String(item.header)}</Text>
          ) : (
            <View style={[s.row, { backgroundColor: t.card, borderColor: t.line }]}>
              <Pressable style={[s.row0, s.fill]} onPress={() => toggleItem(item.id, !item.checked)}>
                <View style={[s.check, { borderColor: item.checked ? t.accent : t.sub, backgroundColor: item.checked ? t.accent : "transparent" }]}>
                  {item.checked ? <Text style={{ color: "#fff", fontWeight: "700" }}>✓</Text> : null}
                </View>
                <Text style={[s.rowText, { color: item.checked ? t.sub : t.text, textDecorationLine: item.checked ? "line-through" : "none" }]}>
                  {String(item.name)}{item.qty ? `  ·  ${item.qty}` : ""}
                </Text>
              </Pressable>
              <Pressable hitSlop={10} onPress={() => deleteItem(item.id)}><Text style={{ color: t.sub, fontSize: 18 }}>✕</Text></Pressable>
            </View>
          )
        }
      />
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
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
