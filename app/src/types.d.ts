// react-native-sse levert geen typedefinities mee; we gebruiken het enkel als EventSource-polyfill.
declare module "react-native-sse";

// Enkel de kern van qrcode (matrix van modules), zonder canvas/png/fs.
declare module "qrcode/lib/core/qrcode.js" {
  export function create(
    text: string,
    options?: { errorCorrectionLevel?: "L" | "M" | "Q" | "H" },
  ): { modules: { size: number; data: ArrayLike<number> } };
}
