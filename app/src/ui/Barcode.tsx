import { memo, useMemo, type ReactElement } from "react";
import { Text, View } from "react-native";
import Svg, { Rect } from "react-native-svg";
import { encodeCard, type CardFormat } from "../core/cards";

/** Aaneengesloten '1'-modules samenvoegen tot één rechthoek (veel minder SVG-elementen). */
function runs(bits: ArrayLike<number | string>, offset: number, stride = 1, count = bits.length): [number, number][] {
  const out: [number, number][] = [];
  let start = -1;
  for (let i = 0; i <= count; i++) {
    const on = i < count && (bits[offset + i * stride] === 1 || bits[offset + i * stride] === "1");
    if (on && start < 0) start = i;
    if (!on && start >= 0) { out.push([start, i - start]); start = -1; }
  }
  return out;
}

/**
 * Barcode of QR op een WITTE achtergrond met stille zone (scanners aan de kassa hebben dat nodig, ook in dark mode).
 * `width` = breedte in pixels van het hele blok.
 */
export const Barcode = memo(function Barcode({ number, format, width }: { number: string; format: CardFormat; width: number }) {
  const enc = useMemo(() => encodeCard(number, format), [number, format]);
  if (enc.kind === "none") return null;

  if (enc.kind === "qr") {
    const quiet = 4, n = enc.size, total = n + quiet * 2;
    const px = Math.max(1, Math.floor(width / total)) * total; // geheel aantal pixels per module = scherpe randen
    const rects: ReactElement[] = [];
    for (let r = 0; r < n; r++) {
      for (const [x, w] of runs(enc.data as ArrayLike<number>, r * n, 1, n)) {
        rects.push(<Rect key={`${r}-${x}`} x={quiet + x} y={quiet + r} width={w} height={1} fill="#000" />);
      }
    }
    return (
      <View style={{ backgroundColor: "#fff", width: px, height: px }}>
        <Svg width={px} height={px} viewBox={`0 0 ${total} ${total}`}>{rects}</Svg>
      </View>
    );
  }

  const quiet = 10, n = enc.modules.length, total = n + quiet * 2;
  const unitHeight = Math.min(90, Math.max(50, total * 0.45));
  const unit = Math.max(1, Math.floor(width / total)); // geheel aantal pixels per module = scherpe randen
  const px = unit * total;
  const height = Math.round(unitHeight * unit);
  return (
    <View>
      <View style={{ backgroundColor: "#fff", width: px, height }}>
        <Svg width={px} height={height} viewBox={`0 0 ${total} ${unitHeight}`} preserveAspectRatio="none">
          {runs(enc.modules.split(""), 0).map(([x, w]) => (
            <Rect key={x} x={quiet + x} y={0} width={w} height={unitHeight} fill="#000" />
          ))}
        </Svg>
      </View>
      {enc.fellBack && (
        <Text style={{ color: "#b45309", fontSize: 12, marginTop: 4 }}>
          Dit nummer past niet bij het gekozen type; het wordt als Code 128 getoond.
        </Text>
      )}
    </View>
  );
});
