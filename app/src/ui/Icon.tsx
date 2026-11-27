import Svg, { Circle, Path, Rect } from "react-native-svg";

export type IconName = "cart" | "card" | "snow" | "calendar" | "edit";

/** Simpele lijn-pictogrammen (24x24), zelf getekend zodat er geen icoonbibliotheek nodig is. */
export function Icon({ name, size = 28, color = "#fff" }: { name: IconName; size?: number; color?: string }) {
  const p = { stroke: color, strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === "cart" && (
        <>
          <Path {...p} d="M3 4h2l2.3 10.2a1.2 1.2 0 0 0 1.2.9h8.6a1.2 1.2 0 0 0 1.2-.9L19.8 8H6.1" />
          <Circle {...p} cx="9.3" cy="19" r="1.4" />
          <Circle {...p} cx="16.7" cy="19" r="1.4" />
        </>
      )}
      {name === "card" && (
        <>
          <Rect {...p} x="2.5" y="5" width="19" height="14" rx="3" />
          <Path {...p} d="M2.5 10h19M6 15h4" />
        </>
      )}
      {name === "snow" && <Path {...p} d="M12 2v20M3.5 7l17 10M3.5 17l17-10" />}
      {name === "edit" && <Path {...p} d="M4 20h4L19.2 8.8a2.1 2.1 0 0 0-3-3L5 17v3zM14.5 7.5l3 3" />}
      {name === "calendar" && (
        <>
          <Rect {...p} x="3" y="5" width="18" height="16" rx="3" />
          <Path {...p} d="M3 10h18M8 3v4M16 3v4" />
        </>
      )}
    </Svg>
  );
}
