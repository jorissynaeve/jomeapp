// Webversie (PWA op iPhone en Android): camera via getUserMedia, decoderen met ZXing (pure JavaScript, werkt ook in Safari).
import { BarcodeFormat, BrowserMultiFormatReader, DecodeHintType } from "@zxing/library";
import { createElement, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { CardFormat } from "../core/cards";
import type { ScannerProps } from "./scannerTypes";

const TO_CARD_FORMAT: Partial<Record<BarcodeFormat, CardFormat>> = {
  [BarcodeFormat.EAN_13]: "ean13",
  [BarcodeFormat.EAN_8]: "ean8",
  [BarcodeFormat.UPC_A]: "upca",
  [BarcodeFormat.CODE_128]: "code128",
  [BarcodeFormat.CODE_39]: "code39",
  [BarcodeFormat.ITF]: "itf",
  [BarcodeFormat.CODABAR]: "codabar",
  [BarcodeFormat.QR_CODE]: "qr",
};

export default function Scanner({ onResult, onCancel }: ScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [error, setError] = useState("");
  const done = useRef(false);

  useEffect(() => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("De camera is niet beschikbaar. Open de app via https en geef toegang tot de camera.");
      return;
    }
    // Enkel formaten die we ook kunnen tonen; sneller en minder foute treffers.
    const hints = new Map<DecodeHintType, unknown>([
      [DecodeHintType.POSSIBLE_FORMATS, Object.keys(TO_CARD_FORMAT).map(Number)],
      [DecodeHintType.TRY_HARDER, true],
    ]);
    const reader = new BrowserMultiFormatReader(hints, 300);
    let cancelled = false;

    reader
      .decodeFromConstraints(
        { audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } },
        videoRef.current!,
        (result) => {
          if (!result || done.current || cancelled) return;
          done.current = true;
          const fmt = TO_CARD_FORMAT[result.getBarcodeFormat()] ?? "code128";
          reader.reset();
          onResult(result.getText(), fmt);
        },
      )
      .catch((e: unknown) => {
        const name = (e as { name?: string })?.name;
        setError(
          name === "NotAllowedError"
            ? "Geen toegang tot de camera. Sta de camera toe in de instellingen van je browser of telefoon."
            : name === "NotFoundError"
              ? "Er is geen camera gevonden op dit toestel."
              : "De camera kon niet gestart worden.",
        );
      });

    return () => { cancelled = true; reader.reset(); };
  }, []);

  return (
    <View style={{ gap: 12 }}>
      {error ? (
        <Text style={{ color: "#c0392b" }}>{error}</Text>
      ) : (
        <>
          {createElement("video", {
            ref: videoRef,
            muted: true,
            playsInline: true,          // iOS: zonder dit opent de video schermvullend en start de scan niet
            autoPlay: true,
            style: { width: "100%", maxHeight: 320, borderRadius: 12, backgroundColor: "#000", objectFit: "cover" },
          })}
          <Text style={{ color: "#888" }}>Richt de camera op de barcode of QR-code van de kaart.</Text>
        </>
      )}
      <Pressable onPress={onCancel}><Text style={{ color: "#1a7f5a", fontSize: 16 }}>Annuleren</Text></Pressable>
    </View>
  );
}
