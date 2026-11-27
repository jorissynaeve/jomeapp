import { useEffect, useMemo, useState } from "react";
import { FlatList, Image, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { FORMATS, encodeCard, filterCards, suggestStores, validateCard, type CardFormat } from "../core/cards";
import { visibleCards, type Rec } from "../core/model";
import { fileUrl } from "../pb";
import { useStore } from "../store";
import { addCard, deleteCard, markCardUsed, removeCardLogo, updateCard, uploadCardLogo } from "../sync";
import { Barcode } from "../ui/Barcode";
import { cardLook } from "../ui/look";
import { pickLogo } from "../ui/pickLogo";
import Scanner from "../ui/Scanner";
import { confirm, s, type Theme } from "../ui/shared";
import { LogoBadge, WalletCard } from "../ui/WalletCard";

const COLORS = ["#e30613", "#f08300", "#f5c400", "#1a7f5a", "#0072bc", "#6f42c1", "#d63384", "#333333"];
const letterOf = (name: string) => (name.trim()[0] ?? "?").toUpperCase();

// ---- overzicht: pasjes in 2 kolommen ---------------------------------------------------------------
export function CardsScreen({ t, onHome, onOpen, onNew }: { t: Theme; onHome: () => void; onOpen: (id: string) => void; onNew: () => void }) {
  const { data } = useStore();
  const [q, setQ] = useState("");
  const all = useMemo(() => visibleCards(data), [data]);
  const stores = useMemo(() => Object.values(data.stores ?? {}), [data.stores]);
  const cards = useMemo(() => filterCards(all, q), [all, q]);
  const rows: (Rec | { id: "__pad" })[] = cards.length % 2 ? [...cards, { id: "__pad" }] : cards; // laatste rij netjes links uitgelijnd

  return (
    <View style={[s.fill, { padding: 16 }]}>
      <Pressable onPress={onHome} hitSlop={12}><Text style={{ color: t.link, fontSize: 16 }}>‹ Start</Text></Pressable>
      <Text style={[s.h1, { color: t.text }]}>Kaarten</Text>
      <View style={s.addRow}>
        <TextInput
          style={[s.input, s.fill, { backgroundColor: t.card, color: t.text, borderColor: t.line, marginBottom: 0 }]}
          placeholder={all.length ? `Zoek in ${all.length} kaart${all.length === 1 ? "" : "en"}…` : "Zoeken…"}
          placeholderTextColor={t.sub} value={q} onChangeText={setQ} autoCapitalize="none"
        />
        <Pressable style={[s.btnSq, { backgroundColor: t.accent }]} onPress={onNew} accessibilityLabel="Kaart toevoegen">
          <Text style={s.btnText}>+</Text>
        </Pressable>
      </View>
      <FlatList
        data={rows}
        numColumns={2}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        columnWrapperStyle={{ gap: 12 }}
        contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
        ListEmptyComponent={
          <Text style={{ color: t.sub, marginTop: 24 }}>
            {all.length ? "Geen kaart gevonden." : "Nog geen kaarten. Tik op + om je eerste kaart toe te voegen."}
          </Text>
        }
        renderItem={({ item }) =>
          item.id === "__pad" ? <View style={{ flex: 1 }} /> : <WalletCard card={item as Rec} stores={stores} onPress={() => onOpen(item.id)} />
        }
      />
    </View>
  );
}

// ---- grote weergave (aan de kassa) ---------------------------------------------------------------------
export function CardView({ t, id, onBack, onEdit }: { t: Theme; id: string; onBack: () => void; onEdit: () => void }) {
  const { data } = useStore();
  const { width } = useWindowDimensions();
  const card = data.cards[id];
  const stores = useMemo(() => Object.values(data.stores ?? {}), [data.stores]);
  const size = Math.min(width - 48, 440);

  useEffect(() => { markCardUsed(id); }, [id]);

  // Scherm aan houden zolang de kaart getoond wordt (best effort; niet overal ondersteund).
  useEffect(() => {
    if (Platform.OS !== "web") return;
    let lock: { release: () => Promise<void> } | null = null;
    (navigator as any).wakeLock?.request?.("screen").then((l: any) => { lock = l; }).catch(() => {});
    return () => { lock?.release().catch(() => {}); };
  }, []);

  if (!card || card.deleted) {
    return (
      <View style={[s.fill, { padding: 16 }]}>
        <Pressable onPress={onBack} hitSlop={12}><Text style={{ color: t.link, fontSize: 16 }}>‹ Kaarten</Text></Pressable>
        <Text style={{ color: t.sub, marginTop: 24 }}>Deze kaart bestaat niet meer.</Text>
      </View>
    );
  }
  const number = String(card.number ?? "");
  const format = card.format as CardFormat;
  const hasCode = encodeCard(number, format).kind !== "none";
  const look = cardLook(card, stores);

  return (
    <ScrollView style={s.fill} contentContainerStyle={{ padding: 16, alignItems: "stretch" }}>
      <View style={s.rowBetween}>
        <Pressable onPress={onBack} hitSlop={12}><Text style={{ color: t.link, fontSize: 16 }}>‹ Kaarten</Text></Pressable>
        <Pressable onPress={onEdit} hitSlop={12}><Text style={{ color: t.link, fontSize: 16 }}>Bewerken</Text></Pressable>
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", marginVertical: 14 }}>
        <View style={{ marginRight: 14 }}><LogoBadge uri={look.uri} letter={letterOf(String(card.name))} color={look.color} size={56} /></View>
        <Text style={{ color: t.text, fontSize: 26, fontWeight: "700", flexShrink: 1 }}>{String(card.name)}</Text>
      </View>

      <View style={{ alignItems: "center" }}>
        {hasCode && (
          // Witte kaart met veel ruimte rondom: scanners aan de kassa lezen dit het best, ook in het donker thema.
          <View style={{ backgroundColor: "#fff", padding: 12, borderRadius: 12 }}>
            <Barcode number={number} format={format} width={size - 24} />
          </View>
        )}
        <Text selectable style={{ color: t.text, fontSize: hasCode ? 22 : 34, letterSpacing: 2, marginTop: 20, fontVariant: ["tabular-nums"] }}>
          {number}
        </Text>
        {!!card.note && <Text style={{ color: t.sub, marginTop: 12 }}>{String(card.note)}</Text>}
        {hasCode && Platform.OS === "web" && (
          <Text style={{ color: t.sub, fontSize: 12, marginTop: 20, textAlign: "center" }}>Tip: zet je schermhelderheid hoog aan de kassa.</Text>
        )}
      </View>
    </ScrollView>
  );
}

// ---- toevoegen / bewerken -------------------------------------------------------------------------------
export function CardEditor({ t, id, onDone, onCancel }: { t: Theme; id: string | null; onDone: (id: string | null) => void; onCancel: () => void }) {
  const { data } = useStore();
  const { width } = useWindowDimensions();
  const existing = id ? data.cards[id] : undefined;
  const stores = useMemo(() => Object.values(data.stores ?? {}), [data.stores]);

  const [name, setName] = useState(String(existing?.name ?? ""));
  const [number, setNumber] = useState(String(existing?.number ?? ""));
  const [format, setFormat] = useState<CardFormat>((existing?.format as CardFormat) ?? "code128");
  const [color, setColor] = useState(String(existing?.color ?? ""));
  const [note, setNote] = useState(String(existing?.note ?? ""));
  const [scanning, setScanning] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const field = [s.input, { backgroundColor: t.card, color: t.text, borderColor: t.line }];

  const suggestions = useMemo(() => suggestStores(stores, name), [stores, name]);
  // Hoe de kaart er nu uitziet (op basis van wat er getypt is; eigen logo enkel als de kaart al bestaat)
  const look = cardLook({ ...(existing ?? { id: "" }), name, color, logo: existing?.logo } as Rec, stores);

  const save = () => {
    const problem = validateCard(name, number, format);
    if (problem) return setErr(problem);
    const input = { name, number, format, color, note };
    if (id) { updateCard(id, input); onDone(id); }
    else onDone(addCard(input));
  };

  const chooseLogo = async () => {
    if (!id) return;
    setErr(""); setBusy(true);
    try {
      const blob = await pickLogo();
      if (blob) await uploadCardLogo(id, blob);
    } catch (e: any) { setErr(e?.message ?? "Logo kiezen mislukt."); }
    finally { setBusy(false); }
  };
  const clearLogo = async () => {
    if (!id) return;
    setErr(""); setBusy(true);
    try { await removeCardLogo(id); } catch (e: any) { setErr(e?.message ?? "Logo verwijderen mislukt."); }
    finally { setBusy(false); }
  };

  const preview = number.trim() && encodeCard(number, format).kind !== "none";

  return (
    <ScrollView style={s.fill} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <View style={s.rowBetween}>
        <Pressable onPress={onCancel} hitSlop={12}><Text style={{ color: t.link, fontSize: 16 }}>‹ Annuleren</Text></Pressable>
        <Pressable onPress={save} hitSlop={12}><Text style={{ color: t.link, fontSize: 16, fontWeight: "700" }}>Bewaren</Text></Pressable>
      </View>
      <Text style={[s.h1, { color: t.text }]}>{id ? "Kaart bewerken" : "Nieuwe kaart"}</Text>

      {scanning ? (
        <Scanner
          onCancel={() => setScanning(false)}
          onResult={(text, fmt) => { setNumber(text); setFormat(fmt); setScanning(false); setErr(""); }}
        />
      ) : (
        <Pressable style={[s.btn, { backgroundColor: t.accent, marginBottom: 12 }]} onPress={() => setScanning(true)}>
          <Text style={s.btnText}>Scan barcode met camera</Text>
        </Pressable>
      )}

      <TextInput style={[...field, { marginBottom: suggestions.length ? 6 : 12 }]} placeholder="Naam (bv. Colruyt Xtra)" placeholderTextColor={t.sub} value={name} onChangeText={setName} />
      {suggestions.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginBottom: 12, flexGrow: 0 }}>
          {suggestions.map((st) => (
            <Pressable
              key={st.id}
              onPress={() => setName(String(st.name))}
              style={{ flexDirection: "row", alignItems: "center", paddingVertical: 6, paddingLeft: 6, paddingRight: 12, borderRadius: 22, borderWidth: 1, borderColor: t.line, backgroundColor: t.card, marginRight: 8 }}
            >
              <View style={{ marginRight: 8 }}>
                <LogoBadge uri={st.logo ? fileUrl("stores", st.id, String(st.logo), "128x128") : null} letter={letterOf(String(st.name))} color={String(st.color || "#1a7f5a")} size={28} />
              </View>
              <Text style={{ color: t.text }}>{String(st.name)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <TextInput style={field} placeholder="Nummer van de kaart" placeholderTextColor={t.sub} value={number} onChangeText={setNumber} autoCapitalize="none" autoCorrect={false} />

      <Text style={{ color: t.sub, marginBottom: 6 }}>Type barcode</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", marginBottom: 12 }}>
        {FORMATS.map((f) => (
          <Pressable
            key={f.id}
            onPress={() => setFormat(f.id)}
            style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, borderWidth: 1, marginRight: 8, marginBottom: 8,
              borderColor: format === f.id ? t.accent : t.line, backgroundColor: format === f.id ? t.accent : t.card }}
          >
            <Text style={{ color: format === f.id ? "#fff" : t.text }}>{f.label}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={{ color: t.sub, marginBottom: 6 }}>Logo</Text>
      <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 12 }}>
        <View style={{ marginRight: 14 }}><LogoBadge uri={look.uri} letter={letterOf(name)} color={look.color} size={56} /></View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text }}>
            {look.source === "own" ? "Eigen logo" : look.source === "store" ? `Logo van ${String(look.store?.name)} (catalogus)` : "Geen logo: gekleurde letter"}
          </Text>
          {id ? (
            <View style={{ flexDirection: "row", marginTop: 6 }}>
              <Pressable onPress={chooseLogo} disabled={busy} hitSlop={8}><Text style={{ color: t.link }}>{busy ? "Bezig…" : look.source === "own" ? "Ander logo kiezen" : "Eigen logo kiezen"}</Text></Pressable>
              {existing?.logo ? <Pressable onPress={clearLogo} disabled={busy} hitSlop={8} style={{ marginLeft: 16 }}><Text style={{ color: t.danger }}>Verwijderen</Text></Pressable> : null}
            </View>
          ) : (
            <Text style={{ color: t.sub, fontSize: 12, marginTop: 4 }}>Bewaar de kaart eerst; daarna kun je een eigen logo kiezen.</Text>
          )}
        </View>
      </View>

      <Text style={{ color: t.sub, marginBottom: 6 }}>Kleur (optioneel, anders de kleur van het logo)</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", marginBottom: 12 }}>
        {["", ...COLORS].map((c) => (
          <Pressable
            key={c || "geen"}
            onPress={() => setColor(c)}
            accessibilityLabel={c ? `Kleur ${c}` : "Automatische kleur"}
            style={{ width: 34, height: 34, borderRadius: 17, marginRight: 10, marginBottom: 8, backgroundColor: c || t.card,
              borderWidth: color === c ? 3 : 1, borderColor: color === c ? t.text : t.line, alignItems: "center", justifyContent: "center" }}
          >
            {!c && <Text style={{ color: t.sub }}>A</Text>}
          </Pressable>
        ))}
      </View>

      <TextInput style={field} placeholder="Notitie (optioneel)" placeholderTextColor={t.sub} value={note} onChangeText={setNote} />

      {!!preview && (
        <View style={{ alignItems: "center", marginBottom: 12 }}>
          <Text style={{ color: t.sub, marginBottom: 6, alignSelf: "flex-start" }}>Voorbeeld</Text>
          <View style={{ backgroundColor: "#fff", padding: 12, borderRadius: 12 }}>
            <Barcode number={number} format={format} width={Math.min(width - 72, 360)} />
          </View>
        </View>
      )}

      {!!err && <Text style={{ color: t.danger, marginBottom: 8 }}>{err}</Text>}
      <Pressable style={[s.btn, { backgroundColor: t.accent }]} onPress={save}><Text style={s.btnText}>Bewaren</Text></Pressable>

      {!!id && (
        <Pressable
          style={{ marginTop: 20, alignItems: "center" }}
          onPress={() => confirm("Kaart verwijderen", `“${name}” verwijderen voor het hele huishouden?`, () => { deleteCard(id); onDone(null); })}
        >
          <Text style={{ color: t.danger }}>Kaart verwijderen</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}
