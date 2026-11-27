import PocketBase, { AsyncAuthStore } from "pocketbase";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import EventSource from "react-native-sse";

// PocketBase realtime gebruikt EventSource; React Native heeft dat niet standaard, het web wel.
if (Platform.OS !== "web") {
  (globalThis as any).EventSource = EventSource;
}

// Web (PWA): API en app worden door dezelfde PocketBase geserveerd -> zelfde origin.
// Native: EXPO_PUBLIC_API_URL (bv. https://jome.jouwdomein.be); 10.0.2.2 = host-pc vanuit de Android-emulator.
export const API_URL: string =
  process.env.EXPO_PUBLIC_API_URL ??
  (Platform.OS === "web" ? (globalThis as any).location?.origin : "http://10.0.2.2:8090");

const AUTH_KEY = "jome_pb_auth_v1";

const authStore = new AsyncAuthStore({
  save: async (serialized) => AsyncStorage.setItem(AUTH_KEY, serialized),
  clear: async () => AsyncStorage.removeItem(AUTH_KEY),
  initial: AsyncStorage.getItem(AUTH_KEY),
});

export const pb = new PocketBase(API_URL, authStore);
pb.autoCancellation(false); // meerdere gelijktijdige requests per collectie zijn normaal in de sync

/** URL van een bestand (logo) dat bij een record hoort; `thumb` bv. "128x128" (server maakt en bewaart de verkleining). */
export function fileUrl(collection: string, recordId: string, file: string, thumb?: string): string {
  return `${API_URL}/api/files/${collection}/${recordId}/${encodeURIComponent(file)}${thumb ? `?thumb=${thumb}` : ""}`;
}
