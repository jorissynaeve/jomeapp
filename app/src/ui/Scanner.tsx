// Native-terugval (Android-app): camera-scannen is hier nog niet ingebouwd. De webversie (PWA) kan het wel, zie Scanner.web.tsx.
import { Pressable, Text, View } from "react-native";
import type { ScannerProps } from "./scannerTypes";

export default function Scanner({ onCancel }: ScannerProps) {
  return (
    <View style={{ padding: 16 }}>
      <Text style={{ color: "#b45309", marginBottom: 12 }}>
        Scannen met de camera is in deze app nog niet beschikbaar. Typ het nummer in, of open jomeapp.jorissynaeve.be in Chrome.
      </Text>
      <Pressable onPress={onCancel}><Text style={{ color: "#1a7f5a", fontSize: 16 }}>Sluiten</Text></Pressable>
    </View>
  );
}
