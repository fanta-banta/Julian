# Änderungen an „Keine Zeit“

Hier steht jede Änderung, damit du nachvollziehen kannst, was gemacht wurde. Die neuesten stehen oben.

## 12.12.2026, ruhiger Stil nach Vorbild apple.com (eigene Umsetzung)

Farben bleiben Midnight Cherry, Powder White und Amber. Nichts wurde von Apple übernommen (keine Logos, keine
Apple-Schrift, keine Layouts), nur die Haltung: viel Weißraum, große ruhige Schrift, klare Hierarchie, weiche Übergänge.

- **Schrift:** Nur noch Manrope. Überschriften sehr fett und eng gesetzt (statt Serifenschrift), Text leicht und
  ruhig. Kleine Zeilen über Titeln in normaler Schreibweise statt GROSSBUCHSTABEN.
- **Flächen:** Weiße Karten mit großen runden Ecken (28) ohne Rahmen auf Powder White, mehr Innenabstand.
- **Knöpfe:** Abgerundete Pillen. Hauptknopf Kirsch, Nebenknopf zartes Kirsch-Grau ohne Rahmen.
  Auswahl-Chips ebenfalls als Pillen ohne Rahmen.
- **Übergänge:** Jeder Bildschirm blendet sanft ein und gleitet ein kleines Stück nach oben.
- **Intro und Start:** Alles mittig, große fette Titel, ruhige Punkte als Seitenanzeige.
- **Einrichtung:** Fortschritt als runde Leiste mit „Schritt 3 von 10“, Plus/Minus als runde Flächen.
- **Übersicht:** Große Kirsch-Karte mit mittig gesetzter Restzeit („10 Min.“, Einheit in Amber),
  dicke runde Fortschrittsleiste, Kennzahlen mittig darunter.
- **Code-Sperre:** Zahlentasten als gefüllte runde Flächen, leichte Ziffern.
- **Hinweisfenster:** weiß, große runde Ecken, fetter kurzer Titel.
- Instrument Serif wurde wieder entfernt (Paket deinstalliert), dafür Manrope ExtraBold geladen.
- Dateien: ui.tsx, App.tsx, Intro.tsx, Onboarding.tsx, Dashboard.tsx, Emergency.tsx, ParentOptions.tsx,
  pin.tsx, dialog.tsx, demo.tsx, package.json. Alle 62 Tests grün.

## 12.12.2026, komplett neues Design (Midnight Cherry, Powder White, Amber)

Alle Funktionen sind unverändert, nur das Aussehen ist neu.

**Farben**
- Midnight Cherry `#4A0E22` ist die Hauptfarbe für Startbildschirm, Intro, Code-Sperre, Knöpfe und die große Zeit-Karte.
- Powder White `#F7F3F1` ist der Hintergrund, die Karten sind reines Weiß mit feiner Kante statt farbiger Flächen.
- Amber Yellow `#F2B134` nur als Akzent: Fortschrittsbalken, Ticket-Werte, gefüllte Code-Punkte, kleine
  Überschriften, Zeit-Konto, wenn dort etwas liegt.

**Schriften**
- Überschriften und große Zahlen: Instrument Serif (schmal, elegant, auch kursiv für „Aufgebraucht.“).
- Text: Manrope statt Inter, damit es nicht mehr nach Standard-Vorlage aussieht.
- Kleine Überschriften in Großbuchstaben mit Abstand (z. B. „NOCH ÜBRIG HEUTE“, „3 VON 3 ÜBRIG“).

**Bildschirme**
- Intro: Zähler „01 / 04“ oben, große Serifen-Titel, Tickets mit Perforation (mittleres in Amber), Amber-Punkte.
- Startbildschirm: großer zweizeiliger Schriftzug „Keine Zeit“, Amber-Linie, Slogan kursiv.
- Einrichtung: Schrittanzeige „03 / 10“ mit feiner Linie, größere Titel, Auswahlkarten mit Kirsch-Rahmen,
  Limit als große Zahl mit kleiner Einheit, Knöpfe mit weichen Ecken statt Pillenform.
- Übersicht: Datum oben, Restzeit riesig in Serifenschrift („10 Min.“, Einheit in Amber), Kennzahlen durch feine
  Linien getrennt, Tickets als Kirsch-Eintrittskarten mit Amber-Wert, Zeit pro App mit feinen Balken.
- Code-Sperre: Zahlenfeld mit feinen Ringen statt Flächen, Punkte füllen sich in Amber.
- Hinweisfenster: Powder White mit kleiner Amber-Linie und großem Serifen-Titel.
- Notfall, Eltern-Bereich und App-Auswahl im gleichen Stil.

**Außerdem**
- App-Symbol neu: Sanduhr in Powder White mit Amber-Sand auf Midnight Cherry (auch Android-Symbol, Startbild, Favicon).
- Android-Sperrbildschirm, Eltern-Webseite und die E-Mail an die Eltern in den neuen Farben.
- Neue Schrift-Pakete: @expo-google-fonts/instrument-serif und @expo-google-fonts/manrope.
- Dateien: ui.tsx, App.tsx, Intro.tsx, Onboarding.tsx, Dashboard.tsx, Emergency.tsx, ParentOptions.tsx, pin.tsx,
  dialog.tsx, demo.tsx, assets/*.png, app.json, BlockActivity.kt, eltern-seite/index.html, logic.ts (E-Mail).
- Alle 62 Tests grün. Die neuen Farben gelten auf dem Handy erst mit einer neuen APK.

## 12.12.2026, eigene App-Zeit verlängern (deine Antwort: ja, aber nur mit Code)

- Im Eltern-Bereich (nur mit Bildschirmcode) hat jede App mit eigener Zeit jetzt den Knopf **„Verlängern“**.
  Dort wählt ein Elternteil +15 Min., +30 Min. oder +1 Std. Die Verlängerung gilt **nur heute**, morgen gilt
  wieder die normale Zeit. Mehrere Verlängerungen am selben Tag zählen zusammen.
- In der Liste und auf der Übersicht unter „Zeit pro App“ steht dann z. B. „30 Min. pro Tag, heute +15 Min.“.
- Android: Der Hintergrunddienst rechnet die Verlängerung von heute zur eigenen App-Zeit dazu. Der Sperrbildschirm
  sagt jetzt auch, dass ein Elternteil die Zeit mit dem Code verlängern kann.
- Im Notfall-Bildschirm steht ein Hinweis, wo Eltern die eigene Zeit einer App verlängern.
- Tickets verlängern die eigene App-Zeit weiterhin nicht (nur die gemeinsame Zeit).
- Dateien: parentOptions.ts, ParentOptions.tsx, Dashboard.tsx, Emergency.tsx, Onboarding.tsx,
  screenTime.android.ts, Rules.kt, BlockerService.kt, BlockActivity.kt, ScreenTimeAndroidModule.kt.
- Neue Tests: Verlängerung gilt nur heute und zählt zusammen, Ablauf im Eltern-Bereich, Übergabe an Android.
  Jetzt 62 Tests, alle grün. Android-Code erneut gegen Android 15 übersetzt: ohne Fehler.

## 12.12.2026, Testlauf (während du im Gym warst)

**Was ich getestet habe**
- Alle 61 automatischen Tests (Einrichtung, Übersicht, Tickets, Notfall, E-Mail-Anfrage, Eltern-Bereich, Code-Sperre, Android-Anbindung).
- Typprüfung für iPhone, Android und Web.
- Die Vorschau im Browser komplett durchgeklickt: Einrichtung mit Tageslimit und mit Wochenguthaben,
  Ausnahme-App, eigene Zeit für eine App, Ticket einlösen, Notfall per E-Mail (Eltern schenken 30 Min.),
  Eltern-Bereich mit Code, eigene Zeit hinzufügen und entfernen, 4-stelliger Code. Keine Fehler in der Konsole.
- Den Android-Code (Sperrbildschirm, Hintergrunddienst, Regeln, Zeitmessung) zum ersten Mal hier im Container
  gegen Android 15 übersetzt: ohne Fehler. Die Datei mit der Verbindung zur App (ScreenTimeAndroidModule.kt)
  braucht Expo und lässt sich nur beim richtigen APK-Build prüfen.

**Was ich verbessert habe**
1. **Sperrbildschirm bei eigener App-Zeit (Android):** Bisher stand dort immer „öffne Keine Zeit für ein Ticket“,
   auch wenn nur die eigene Zeit einer einzelnen App abgelaufen war. Tickets helfen da aber nicht. Jetzt steht dort:
   „Die eigene Zeit für diese App ist für heute aufgebraucht. Morgen geht es weiter. Deine anderen Apps kannst du
   weiter nutzen.“ (Dateien: BlockActivity.kt, BlockerService.kt)
2. **Zeit pro App:** Die Karte sagt jetzt dazu, ob die Minuten von „heute“ oder „diese Woche“ sind. Beim
   Wochenguthaben war das vorher unklar. (Dashboard.tsx)
3. **Code festlegen:** Beim Schritt „Code wiederholen“ gibt es jetzt „Neu beginnen“. Vorher kam man nur durch
   eine absichtlich falsche Eingabe zurück, zum Beispiel um eine andere Ziffernanzahl zu wählen. (Onboarding.tsx)
4. **Neue Tests:** 4-stelliger Code entsperrt nach 4 Ziffern, „Neu beginnen“ beim Code.
5. **README** auf den aktuellen Stand gebracht (Code 4–8 Ziffern, Tickets frei wählbar, Zeit-Konto,
   Eltern-Bereich, was auf dem iPhone nicht geht).

**Was mir aufgefallen ist, aber eine Entscheidung von dir braucht (nicht geändert)**
- Ist die eigene Zeit einer App aufgebraucht (z. B. TikTok 30 Min.), können weder Tickets noch die Eltern
  (Notfallknopf) diese App für heute wieder freigeben. → Erledigt, siehe oben.
- In der Zusammenfassung stehen unter „Begrenzte Apps“ auch Apps, die danach als Ausnahme gewählt wurden
  (sie stehen zusätzlich unter „Ohne Limit“). Das ist richtig, liest sich aber doppelt.

## 12.12.2026, neue Funktionen (vormittags)
- Roboter mit Sprechblase eingebaut und auf deinen Wunsch wieder entfernt.
- Einrichtung beginnt mit „Wie heißt du?“ (Name oder Spitzname, Pflicht).
- Bildschirmcode: Eltern wählen 4, 5, 6, 7 oder 8 Ziffern.
- Übersicht zeigt Verbraucht, Zeit-Konto und Gesamt, dazu eine Karte „Zeit-Konto“ (Tickets, Eltern, gespart)
  und eine Karte „Zeit pro App“.
- Zeit-Konto: Ticket-Minuten laufen nur, solange eine begrenzte App offen ist, und halten beim Schließen an.
- Eltern-Bereich (nur mit Code, auch während der Sperrfrist): ungenutzte Zeit auf den nächsten Tag bzw. die
  nächste Woche übertragen (höchstens ein ganzes Limit) und eigene Zeit für einzelne Apps.
- Neuer Einrichtungsschritt „Zeit für einzelne Apps“ direkt nach dem Limit, plus Knopf
  „Zeit für einzelne Apps festlegen“ auf der Übersicht.
- Tickets bei der Einrichtung frei wählbar: 1–7 pro Woche, 5/10/15/20/30 Minuten.
- Nur Android: Zeit pro App, eigene App-Zeiten und Übertrag (das iPhone gibt keine Minuten an Apps heraus).
