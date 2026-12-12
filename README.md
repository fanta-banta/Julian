# Keine Zeit – Unterricht ist handyfrei.

Expo-App (SDK 58, React Native, TypeScript): Während des Unterrichts sind auf dem Handy alle Apps gesperrt,
bis der Unterricht vorbei ist. Telefon und Notruf gehen immer.

Der Stand vor dem Umbau (Tageslimits, Tickets, Zeit-Konto, E-Mail-Freigabe usw.) liegt auf GitHub im Zweig
`vor-schulmodus-umbau`.

## Funktionen
- Einrichtung in 4 Schritten: Erlaubnis, Eltern-Code, Unterrichtszeiten, Start
- Unterrichtszeiten aus dem **WebUntis-Stundenplan** (privater iCal-Link aus dem WebUntis-Profil) oder als
  **feste Schulzeiten** (Schultage, Beginn, Ende)
- Ausgefallene Stunden und Freistunden (Lücken ab 45 Min.) sind frei, kurze Pausen bleiben gesperrt
- Stundenplan wird alle 2 Stunden neu geladen, wenn die App offen ist; ohne Internet gilt der letzte Stand
- Übersicht: „Unterricht.“ / „Frei.“ / „Ausgesetzt.“, die nächsten Sperrzeiten
- Eltern-Bereich (nur mit Eltern-Code, 4–8 Ziffern, nach 5 Fehlversuchen 15 Min. Pause): Zeiten ändern,
  Schul-Modus für heute aussetzen (Krankheit, Ausflug) oder ausschalten
- Schutz gegen Tricks: verstellte Uhrzeit/Zeitzone sperrt alle Apps (Android), zurückgestellte Uhr wird erkannt
  (alle Geräte), „Schutz vor dem Löschen“ per Geräteadministrator (Android)
- Vorschau-Modus im Browser mit Beispiel-Stundenplan (sperrt nichts)

## iPhone (iOS 16.4+) und Android (8+), kein Expo Go

### iPhone
Sperren über Apples Screen Time API (`react-native-device-activity`): pro Unterrichts-Block ein Zeitraum, in dem
iOS alle Apps sperrt (Block-All-Modus). Telefon und Notruf sperrt Apple nie. Läuft nur als eigener Build und braucht:
1. Ein Apple-Developer-Konto (99 € pro Jahr).
2. Apples **Family Controls (Distribution)**-Freigabe für `de.keinezeit.app` und die drei Erweiterungen
   (`.ActivityMonitor`, `.ShieldAction`, `.ShieldConfiguration`):
   https://developer.apple.com/contact/request/family-controls-distribution
3. Die Team-ID in `app.json` unter `ios.appleTeamId` eintragen.

### Android
Eigenes Modul `modules/screen-time-android`: Ein Hintergrunddienst prüft alle 2 Sekunden die geöffnete App und
zeigt während des Unterrichts den Sperrbildschirm (mit Knopf „Telefon“). Frei bleiben Telefon, Notruf,
Startbildschirm, Einstellungen und Keine Zeit. Beim ersten Start erlaubt man „Nutzungszugriff“, „Über anderen Apps
einblenden“ und „Schutz vor dem Löschen“. Für den Play Store muss die Nutzung dieser Berechtigungen begründet werden.

## WebUntis
- Ohne Vertrag geht nur der private Kalender-Link (iCal) jedes Schülers. Die Schule muss Kalender-Abos für Schüler
  bei Untis freigeschaltet haben.
- Für Schulen als Kunden (alle Schüler auf einmal, Vertretungen sofort) braucht es die offizielle
  Untis-Schnittstelle für Integrationspartner und eine Freischaltung durch jede Schule.

## Befehle
```bash
npm install
npm test                 # 27 automatische Tests
npm run typecheck        # Typprüfung
npx expo start           # Vorschau
npx eas-cli@latest build --platform android --profile preview   # Android-APK zum Installieren
npx eas-cli@latest build --platform ios --profile preview       # erst nach Apple-Freigabe
```
