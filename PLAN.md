# JomeApp – technisch plan

Gezinsapp voor 2 volwassenen (Android + iPhone). Zie `functioneel.md` voor het doel.
Besluiten uit de discussie: Expo (TypeScript) als één codebase, PocketBase als backend, iPhone als PWA, Android als APK, ICS voor de agenda, Jenkins deployt de backend.

## Structuur

```
backend/   PocketBase (Docker): schema-migraties, hooks, serveert ook de PWA (pb_public)
app/       Expo-app (React Native + web)
  src/core/    pure logica + tests (outbox, merge, selectors)
  src/pb.ts    PocketBase-client (auth in AsyncStorage)
  src/store.ts lokale staat, persistentie, React-hook
  src/sync.ts  lokale acties, outbox legen, ophalen, realtime
Jenkinsfile test -> web-build -> deploy
```

## Hoe het werkt (offline-first)

- Elke actie past eerst de **lokale staat** aan en zet een **mutatie in de outbox** (opgeslagen op het toestel). De UI wacht nooit op het netwerk.
- Een lus verstuurt de outbox **één voor één, in volgorde**. Opeenvolgende updates op hetzelfde record worden samengevoegd (afvinken en weer uitvinken = 1 request), behalve voor de mutatie die al onderweg is.
- **Ids worden op de client gemaakt** (15 tekens, PocketBase-formaat). Een create die opnieuw aankomt geeft `validation_not_unique` en telt als geslaagd, dus herhalen is veilig.
- **Verwijderen = `deleted: true`** (tombstone), zodat een offline wijziging niets kan laten herleven. Opruiming van oude tombstones komt later als hook.
- **Conflicten:** de laatste wijziging die op de server aankomt wint, per veld (dubbel afvinken is dus geen probleem). Server-data die binnenkomt overschrijft nooit een lokale wijziging die nog in de outbox staat.
- **Live:** PocketBase-realtime (SSE) + vangnet: ophalen elke 30 s, bij terug naar de app en bij herstel van verbinding. Ophalen gebruikt de server-`updated` als cursor (geen klokverschil).
- Foutafhandeling per mutatie: netwerk/5xx/429 -> later opnieuw; 401 -> opnieuw aanmelden; 400/403/404 -> mutatie weggooien zodat de wachtrij niet blijft hangen.

## Beveiligingsmodel (getest)

`backend/pb_migrations/1700000001_init_lists.js`. Gebruiker -> één `household`; alle regels vergelijken `@request.auth.household` met het huishouden van het record. Geen open registratie. Huishouden/gebruiker van een record kan niet gewijzigd worden. `backend/scripts/test-rules.mjs` controleert 16 gevallen (ook: item op een lijst van een ander huishouden is geweigerd).

## Klantenkaarten (fase 2)

- **Data:** collectie `cards` per huishouden (`name`, `number`, `format`, `color`, `note`, `deleted`), zelfde toegangsregels, tombstones en offline-wachtrij als lijsten. Beide partners delen alle kaarten.
- **Formaten:** Code 128, EAN-13, EAN-8, UPC-A, Code 39, ITF, Codabar, QR en "enkel nummer" (voor kaarten waarvan de code niet te tekenen is). Ongeldig voor het gekozen type (bv. fout controlecijfer)? Dan wordt het als Code 128 getoond, met een melding.
- **Tonen:** barcode/QR zelf getekend (SVG, `react-native-svg`) op een witte kaart met stille zone, met een geheel aantal pixels per module (scherpe randen), nummer eronder in grote letters, scherm blijft aan (Wake Lock, waar ondersteund).
- **Scannen:** enkel in de webversie (PWA op iPhone en Android): camera via `getUserMedia` + ZXing (pure JS, werkt in Safari), beperkt tot de formaten die we kunnen tonen. De Android-APK toont voorlopig een uitleg; te doen als we de APK echt gebruiken (`expo-camera`).
- **Getest:** `core/cards.test.ts` (rondtest: wat we tekenen leest ZXing weer terug, voor 7 formaten), 25 regeltests in `scripts/test-rules.mjs` (incl. kaarten), en in de browser: kaart aanmaken met validatie, QR-voorvertoning en kleur, bewaren, grote weergave, zoeken, en synchronisatie naar de partner. **Niet getest:** camera-scannen (op geen enkel toestel), schermhelderheid/Wake Lock op iPhone, en de scanner in een iOS-PWA op het beginscherm (bekend gevoelig; test vroeg).
- **Klarna:** er is geen export van barcodes. Kaarten overnemen = opnieuw scannen met de camera, of het nummer typen, of een screenshot van de barcode (nog geen import uit afbeelding).
- **Beveiliging:** het kaartnummer staat leesbaar in de database (SQLite). Onderweg is het versleuteld (HTTPS), op schijf niet; de back-up van `pb_data` bevat het dus ook. Voor 2 gebruikers aanvaardbaar; veldversleuteling is mogelijk als dat later nodig blijkt.

## Lokaal draaien

```bash
cd backend
docker compose up -d --build
docker exec jomeapp-pocketbase /pb/pocketbase superuser upsert ADMIN@LOKAAL WACHTWOORD --dir=/pb_data
PB_ADMIN_EMAIL=... PB_ADMIN_PASS=... node scripts/seed.mjs "Familie" "mail1@x.be:Naam1:wachtwoord1" "mail2@x.be:Naam2:wachtwoord2"
# De image-build test en bouwt de PWA zelf (multi-stage), en PocketBase serveert ze op http://localhost:8090.
# Los aan de app werken met live reload:
cd ../app && npm install && npx expo start      # EXPO_PUBLIC_API_URL=http://<pc-ip>:8090 voor een toestel
node --test src/core/model.test.ts              # unit-tests van de offline-kern
```

Op Git Bash (Windows): zet `MSYS_NO_PATHCONV=1` voor `docker exec`-commando's met paden.

## Nog te doen voor fase 1 is "af"

1. **Domein `jomeapp.jorissynaeve.be`:** `eas.json` is ingevuld en het nginx-blok staat op de server (Cloudflare Origin-wildcardcertificaat dekt het). **Nog te doen door de eigenaar:** DNS-record `jomeapp` in Cloudflare (proxied, naar het IP van de server). Poort 8090 is bewust alleen op `127.0.0.1` gebonden; nginx in Docker bereikt ze via `host.docker.internal`.
2. ~~PWA-installeerbaarheid~~ **gedaan (2026-11-27):** `app/public/` bevat `index.html` (eigen sjabloon met manifest- en iOS-tags), `manifest.json`, iconen (gegenereerd, groen met vinkje) en `sw.js`. Service worker: shell-cache, netwerk eerst met 3 s-terugval op de cache bij lie-fi, `/api/` en `/_/` worden niet onderschept, verouderde `/_expo/`-bestanden worden bij elke geslaagde navigatie opgeruimd. In Chrome getest: registratie, cache-inhoud en koude start met gestopte server (app toont lokale data + "Geen verbinding"). **Niet getest:** daadwerkelijk installeren op Android-Chrome en "Zet op beginscherm" op iPhone/Safari (iOS ondersteunt alleen over HTTPS, dus pas na de uitrol met domein). Controleer op iPhone ook dat de sessie en lokale data na sluiten en heropenen bewaard blijven.
3. **Test op echte toestellen.** In een desktopbrowser tegen lokale PocketBase is doorlopen (2026-11-27): inloggen, bestaande lijst laden, items toevoegen, afvinken (met juiste `checked_by` op de server), offline toevoegen met banner en automatische sync na herstel, en een wijziging van de partner die vanzelf verschijnt (niet uitgesplitst of dat via realtime of via de 30 s-poll kwam). **Nog niet getest:** Android-APK, iPhone/Safari-PWA, twee echte toestellen tegelijk, en echt offline gaan in de browser (er is een stopgezette server gebruikt).
4. **Jenkins:** repo staat op GitHub (publiek). Jenkins kan Docker al gebruiken (`/var/run/docker.sock` is world-writable), dus de pipeline volgt het patroon van de andere jobs (`docker compose build` + `up -d`), met `-p jomeapp` zodat het volume `pb_data` steeds hetzelfde blijft. Te doen: Jenkins-job "Pipeline script from SCM" (repo, branch `*/main`, Jenkinsfile), eenmalig de PocketBase-superuser aanmaken. Opmerking voor later: een world-writable Docker-socket geeft elke lokale gebruiker root; verbeteren door het socket op `root:docker 660` te zetten en enkel `jenkins` in de groep `docker` te zetten.
5. ~~Accounts aanmaken~~ **Uitnodigingen (gedaan):** in het beheerscherm (`/_/`) maak je bij **invites** een record met `household`, `email` en `name`. PocketBase vult `code`, `link` (7 dagen geldig, eenmalig) en `expires` zelf in. Kopieer `link` en stuur ze door; de uitgenodigde kiest zelf een wachtwoord en is meteen aangemeld (route `POST /api/jome/join` in `backend/pb_hooks/invites.pb.js`). Op de Android-app kies je "Ik heb een uitnodiging" en plak je de link of code. Getest: `backend/scripts/test-invites.mjs` (12 gevallen) en in de browser. De env-variabele `JOME_BASE_URL` bepaalt het basisadres van de link (standaard `https://jomeapp.jorissynaeve.be`). Passkey/PIN is nog niet gedaan; nu e-mail + wachtwoord, het toestel blijft aangemeld. Aanbevolen: in het beheerscherm onder Settings > Rate limiting de limiet aanzetten, want `/api/jome/join` is publiek (de code is wel 24 willekeurige tekens).
6. **Back-up** van het volume `pb_data` (SQLite-bestand) naar buiten de server.
7. **Android-APK** via `eas build -p android --profile preview` (Expo-account nodig, gratis niveau volstaat om te starten).

## Bekende beperkingen / keuzes

- Opslag op het toestel = `AsyncStorage` met de volledige staat als JSON. Volstaat voor honderden items en werkt op web én native. Bij duizenden records of bij trage opslag: overstappen op SQLite.
- Afmelden wist de lokale staat, **inclusief nog niet verzonden wijzigingen**.
- Tokens staan in `AsyncStorage` (niet in Keychain/Keystore); acceptabel voor 2 gebruikers, te verbeteren met `expo-secure-store` op native.
- `npm audit` meldt 3 matige kwetsbaarheden (`minimatch` via `expo` -> `@expo/fingerprint`). Dat zijn bouw-/tooling-afhankelijkheden van Expo zelf; `--force` zou Expo downgraden en is niet aangeraden. Opnieuw bekijken bij een volgende Expo-versie.
- PocketBase `v0.40.6`, vastgepind in `backend/Dockerfile` met controle van de checksum.
