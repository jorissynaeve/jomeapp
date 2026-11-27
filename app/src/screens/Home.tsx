import { useMemo } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { openCount, recentCards, visibleCards, visibleLists } from "../core/model";
import { useStore } from "../store";
import { Icon, type IconName } from "../ui/Icon";
import { confirm, type Theme } from "../ui/shared";
import { THEME_LABEL, cycleThemeMode, useThemeMode } from "../ui/themeStore";
import { WalletCard } from "../ui/WalletCard";

function Tile({ t, icon, title, sub, onPress, soon = false }: { t: Theme; icon: IconName; title: string; sub: string; onPress?: () => void; soon?: boolean }) {
  return (
    <Pressable
      disabled={soon}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${sub}`}
      style={{
        flex: 1, aspectRatio: 1 / 1.1, borderRadius: 24, padding: 14, justifyContent: "space-between",
        backgroundColor: soon ? "transparent" : t.tile, borderWidth: soon ? 2 : 1, borderStyle: soon ? "dashed" : "solid",
        borderColor: t.line, opacity: soon ? 0.45 : 1,
      }}
    >
      <View style={{ width: 58, height: 58, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: soon ? t.line : t.accent }}>
        <Icon name={icon} size={32} color="#fff" />
      </View>
      <View>
        <Text style={{ color: t.text, fontSize: 17, fontWeight: "700" }} numberOfLines={1} adjustsFontSizeToFit>{title}</Text>
        <Text style={{ color: t.sub, fontSize: 13, marginTop: 2 }} numberOfLines={1}>{sub}</Text>
      </View>
    </Pressable>
  );
}

export function HomeScreen({ t, onLists, onCards, onOpenCard, onLogout }: {
  t: Theme; onLists: () => void; onCards: () => void; onOpenCard: (id: string) => void; onLogout: () => void;
}) {
  const { data } = useStore();
  const mode = useThemeMode();
  const lists = useMemo(() => visibleLists(data), [data]);
  const open = useMemo(() => lists.reduce((n, l) => n + openCount(data, l.id), 0), [data, lists]);
  const cardCount = useMemo(() => visibleCards(data).length, [data]);
  const stores = useMemo(() => Object.values(data.stores ?? {}), [data.stores]);
  const recent = useMemo(() => recentCards(data, 4), [data]);

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
      <Text style={{ color: t.text, fontSize: 30, fontWeight: "700", marginTop: 8 }}>Hallo!</Text>
      <Text style={{ color: t.sub, fontSize: 14, marginBottom: 16 }}>Wat wil je doen?</Text>

      <View style={{ flexDirection: "row", gap: 14 }}>
        <Tile t={t} icon="cart" title="Boodschappen" sub={lists.length ? `${open} open · ${lists.length} lijst${lists.length === 1 ? "" : "en"}` : "nog geen lijsten"} onPress={onLists} />
        <Tile t={t} icon="card" title="Kaarten" sub={cardCount ? `${cardCount} kaart${cardCount === 1 ? "" : "en"}` : "nog geen kaarten"} onPress={onCards} />
      </View>

      {recent.length > 0 && (
        <>
          <Text style={{ color: t.sub, fontSize: 12, fontWeight: "600", letterSpacing: 0.8, textTransform: "uppercase", marginTop: 24, marginBottom: 10 }}>
            Laatst gebruikt
          </Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {recent.map((c) => (
              <View key={c.id} style={{ flex: 1, maxWidth: "25%" }}>
                <WalletCard card={c} stores={stores} compact onPress={() => onOpenCard(c.id)} />
              </View>
            ))}
          </View>
        </>
      )}

      <View style={{ flexDirection: "row", gap: 14, marginTop: 24 }}>
        <Tile t={t} icon="snow" title="Voorraad" sub="binnenkort" soon />
        <Tile t={t} icon="calendar" title="Agenda" sub="binnenkort" soon />
      </View>

      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 32 }}>
        <Pressable onPress={cycleThemeMode} hitSlop={12}>
          <Text style={{ color: t.sub }}>Thema: {THEME_LABEL[mode]}</Text>
        </Pressable>
        <Pressable onPress={() => confirm("Afmelden", "Lokale gegevens op dit toestel worden gewist.", () => onLogout())} hitSlop={12}>
          <Text style={{ color: t.sub }}>Afmelden</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
