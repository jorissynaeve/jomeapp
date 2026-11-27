import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { canStep, stepQty } from "../core/qty";
import type { Rec } from "../core/model";
import { updateItem } from "../sync";
import { s, type Theme } from "../ui/shared";

/** Een itemrij als formulier: tekst aanpassen en het aantal met – en + (of vrije tekst, bv. "500 g"). */
export function ItemEditRow({ t, item, onDone, onDelete }: { t: Theme; item: Rec; onDone: () => void; onDelete: () => void }) {
  const [name, setName] = useState(String(item.name ?? ""));
  const [qty, setQty] = useState(String(item.qty ?? ""));
  const [err, setErr] = useState("");
  const stepOk = canStep(qty);

  const save = () => {
    if (!name.trim()) return setErr("De naam mag niet leeg zijn.");
    if (name.trim() !== String(item.name ?? "") || qty.trim() !== String(item.qty ?? "")) updateItem(item.id, name, qty);
    onDone();
  };

  const stepper = (label: string, delta: 1 | -1) => (
    <Pressable
      onPress={() => setQty((q) => stepQty(q, delta))}
      disabled={!stepOk}
      accessibilityRole="button"
      accessibilityLabel={delta > 0 ? "Meer" : "Minder"}
      style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: t.line, backgroundColor: t.bg, alignItems: "center", justifyContent: "center", opacity: stepOk ? 1 : 0.35 }}
    >
      <Text style={{ color: t.text, fontSize: 26, lineHeight: 28 }}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={{ backgroundColor: t.card, borderColor: t.accent, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8, gap: 12 }}>
      <TextInput
        autoFocus
        style={[s.input, { backgroundColor: t.bg, color: t.text, borderColor: t.line, marginBottom: 0 }]}
        value={name} onChangeText={(v) => { setName(v); setErr(""); }} onSubmitEditing={save}
        placeholder="Naam" placeholderTextColor={t.sub} autoCapitalize="sentences"
      />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ color: t.sub }}>Aantal</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          {stepper("–", -1)}
          <TextInput
            style={[s.input, { width: 96, height: 48, textAlign: "center", marginBottom: 0, backgroundColor: t.bg, color: t.text, borderColor: t.line }]}
            value={qty} onChangeText={setQty} onSubmitEditing={save} placeholder="1" placeholderTextColor={t.sub}
            accessibilityLabel="Aantal"
          />
          {stepper("+", 1)}
        </View>
      </View>
      {!!err && <Text style={{ color: t.danger }}>{err}</Text>}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {/* Verwijderen kan enkel hier: twee bewuste tikken in plaats van een kruisje dat je per ongeluk raakt */}
        <Pressable onPress={onDelete} accessibilityRole="button" accessibilityLabel={`Verwijder ${String(item.name)}`} style={{ height: 44, justifyContent: "center", marginRight: "auto" }}>
          <Text style={{ color: t.danger, fontSize: 15 }}>Item verwijderen</Text>
        </Pressable>
        <Pressable onPress={onDone} style={{ paddingHorizontal: 16, height: 44, justifyContent: "center" }}>
          <Text style={{ color: t.sub, fontSize: 16 }}>Annuleren</Text>
        </Pressable>
        <Pressable onPress={save} style={{ paddingHorizontal: 20, height: 44, borderRadius: 12, backgroundColor: t.accent, justifyContent: "center" }}>
          <Text style={s.btnText}>Bewaren</Text>
        </Pressable>
      </View>
    </View>
  );
}
