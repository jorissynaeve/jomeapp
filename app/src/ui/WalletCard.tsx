import { Image, Pressable, Text, View } from "react-native";
import Svg, { Rect } from "react-native-svg";
import { readableOn } from "../core/cards";
import type { Rec } from "../core/model";
import { cardLook } from "./look";

/** Witte, afgeronde badge met het logo, of anders een gekleurde beginletter. */
export function LogoBadge({ uri, letter, color, size }: { uri: string | null; letter: string; color: string; size: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.25, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      {uri ? (
        <Image source={{ uri }} style={{ width: size * 0.92, height: size * 0.92 }} resizeMode="contain" accessibilityIgnoresInvertColors />
      ) : (
        <Text style={{ color, fontWeight: "900", fontSize: size * 0.46, letterSpacing: -1 }}>{letter}</Text>
      )}
    </View>
  );
}

const letterOf = (name: string) => (name.trim()[0] ?? "?").toUpperCase();

/** Kaart als echt pasje (verhouding 1,586:1), in de kleur van de winkel. */
export function WalletCard({ card, stores, onPress, compact = false, width }: { card: Rec; stores: Rec[]; onPress: () => void; compact?: boolean; width?: number }) {
  const look = cardLook(card, stores, "128x128");
  const ink = readableOn(look.color);
  const name = String(card.name ?? "");
  const badge = compact ? 30 : 56;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name}
      style={{
        width, aspectRatio: 1.586, borderRadius: compact ? 11 : 14, padding: compact ? 7 : 11, backgroundColor: look.color,
        justifyContent: "space-between", overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)",
        flex: width ? undefined : 1,
      }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <LogoBadge uri={look.uri} letter={letterOf(name)} color={look.color} size={badge} />
        {!compact && (
          <Svg width={26} height={18} viewBox="0 0 26 18" opacity={0.5}>
            {[0, 4, 7, 11, 14, 18, 21, 24].map((x, i) => <Rect key={x} x={x} y={0} width={i % 3 === 0 ? 2.5 : 1.5} height={18} fill={ink} />)}
          </Svg>
        )}
      </View>
      <Text numberOfLines={1} style={{ color: ink, fontWeight: "700", fontSize: compact ? 11 : 14 }}>{name}</Text>
    </Pressable>
  );
}
