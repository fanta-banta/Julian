# Keine Zeit – nutz deine zeit.

Expo-App (SDK 58, React Native, TypeScript), die die Bildschirmzeit junger Menschen begrenzt.

## Funktionen
- Apps auswählen, die begrenzt werden (iPhone: Apples Auswahlliste, Android: Liste aller installierten Apps)
- Name oder Spitzname des Kindes als erster Schritt der Einrichtung
- Ausnahme-Apps, die nie gesperrt werden
- Tageslimit **oder** Wochenguthaben (Montag–Sonntag, selbst einteilen)
- Tickets: 1–7 pro Woche, je 5–30 Minuten (Standard 3 × 10), einlösbar wenn die Zeit aufgebraucht ist.
  Die Minuten landen auf dem Zeit-Konto und laufen nur, solange eine begrenzte App offen ist
- Übersicht: verbraucht / Zeit-Konto / gesamt, Zeit pro App (Android)
- Eigene Zeit für einzelne Apps (Android): bei der Einrichtung oder später im Eltern-Bereich; dort mit dem Code
  auch nur für heute verlängerbar (+15 Min. / +30 Min. / +1 Std.)
- Eltern-Bereich (nur mit Code, jederzeit): eigene Zeit für einzelne Apps, ungenutzte Zeit auf den nächsten
  Tag / die nächste Woche übertragen (höchstens ein ganzes Limit, Android)
- Hinweis vor dem Bestätigen: Änderungen erst nach Ablauf der folgenden Woche (danach nur mit dem Bildschirmcode der Eltern)
- Bildschirmcode: 4–8 Ziffern (wählbar), legt ein Elternteil bei der Einrichtung fest (nach 5 Fehlversuchen 15 Min. Pause)
- Notfall per E-Mail: Kind bittet um mehr Zeit, Eltern entscheiden von überall über einen Link (Server: Supabase, Versand: GMX). Einrichtung: siehe EINRICHTUNG-EMAIL.md
- Schul-Modus (Eltern-Bereich): während des Unterrichts alle Apps gesperrt, Zeiten aus dem WebUntis-Stundenplan
  (privater iCal-Link) oder feste Schulzeiten; Ausfälle und Freistunden sind frei, Telefon/Notruf immer
- Schutz gegen Tricks: verstellte Uhrzeit/Zeitzone sperrt die begrenzten Apps (Android), zurückgestellte Uhr
  bringt keine neuen Tickets (alle Geräte), „Schutz vor dem Löschen“ per Geräteadministrator (Android)
- Notfall vor Ort: Elternteil wählt die Minuten und gibt am Handy des Kindes den Bildschirmcode ein
- Tickets löst das Kind ohne Code selbst ein (für die Zeit, in der gerade kein Elternteil da ist)
- Vorschau-Modus in Expo Go / im Browser (sperrt nichts)

## iPhone (iOS 16.4+) und Android (8+), kein Expo Go

### iPhone
Das echte Sperren nutzt Apples Screen Time API über `react-native-device-activity` und läuft nur als eigener Build.
Dafür braucht ihr:
1. Ein Apple-Developer-Konto (99 € pro Jahr).
2. Apples **Family Controls (Distribution)**-Freigabe für `de.keinezeit.app` und die drei Erweiterungen
   (`.ActivityMonitor`, `.ShieldAction`, `.ShieldConfiguration`):
   https://developer.apple.com/contact/request/family-controls-distribution
   Bis zur Freigabe geht nur ein lokaler Build mit Xcode auf einem Mac.
3. Die Team-ID in `app.json` unter `ios.appleTeamId` eintragen.

iOS gibt keine Minutenzahlen an Apps heraus; die App zeigt nur „läuft“ / „aufgebraucht“. Deshalb gibt es auf dem
iPhone keine Zeit pro App, keine eigene Zeit für einzelne Apps und keinen Übertrag ungenutzter Zeit.

### Android
Eigenes Modul `modules/screen-time-android`: Nutzungszugriff (zählt die Minuten), ein Hintergrunddienst prüft alle
2 Sekunden die geöffnete App und zeigt den Sperrbildschirm, sobald die Zeit aufgebraucht ist. Beim ersten Start
erlaubt man „Nutzungszugriff“, „Über anderen Apps einblenden“ und „Schutz vor dem Löschen“ (Geräteadministrator,
damit die App nicht einfach deinstalliert werden kann). Keine Freigabe von Google nötig, um die APK
zu installieren und zu testen. Für den Play Store muss die Nutzung dieser Berechtigungen begründet werden.

## Befehle
```bash
npm install
npm test                 # 79 automatische Tests (App)
npx deno test supabase/functions/keinezeit/handler.test.ts   # 5 Tests (Server)
npm run typecheck        # Typprüfung
npx expo start           # Vorschau in Expo Go
npx expo run:ios --device                                        # lokaler Build auf dem iPhone (Mac + Xcode)
npx eas-cli@latest build --platform ios --profile preview       # Cloud-Build, erst nach Apple-Freigabe
npx eas-cli@latest build --platform android --profile preview   # Android-APK zum Installieren
```
