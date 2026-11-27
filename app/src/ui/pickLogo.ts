// Native (Android-app): een afbeelding kiezen is hier nog niet ingebouwd. De webversie kan het wel, zie pickLogo.web.ts.
export async function pickLogo(): Promise<Blob | null> {
  throw new Error("Een eigen logo kiezen kan voorlopig enkel in de webversie (jomeapp.jorissynaeve.be).");
}
