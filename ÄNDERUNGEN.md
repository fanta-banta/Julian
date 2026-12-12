# Änderungen an „Keine Zeit“

Hier steht jede Änderung, damit du nachvollziehen kannst, was gemacht wurde. Die neuesten stehen oben.

## 12.12.2026, Eltern-Bereich entfernt

Auf deinen Wunsch („entferne den eltern bereich, der macht keinen sinn“) gibt es keinen Eltern-Bereich und keinen
Eltern-Code mehr.

**Entfernt**
- Eltern-Bereich, Eltern-Code (Zahlenfeld, Fehlversuch-Sperre) und der Einrichtungsschritt dafür
- „Für heute aussetzen“

**Damit der Schul-Modus trotzdem nicht einfach abgeschaltet werden kann**
- Zeiten ändern oder den Schul-Modus beenden geht jederzeit über „Einstellungen > Zeiten ändern“, **gilt aber erst
  nach Ablauf der folgenden Woche** (am Montag danach, mindestens 7 Tage). Bis dahin bleibt alles, wie es ist.
  Das ist dieselbe Regel wie früher bei der Sperrfrist.
- Eine geplante Änderung steht auf der Übersicht („Der Schul-Modus ist ab Montag, 21.12. aus“) und lässt sich mit
  „Änderung zurücknehmen“ wieder löschen.
- Der WebUntis-Stundenplan selbst aktualisiert sich weiter sofort (Ausfälle, Vertretungen). Nur ein neuer Link oder
  andere feste Zeiten warten auf den Stichtag.

**Sonstiges**
- Einrichtung hat jetzt 3 Schritte: Erlaubnis → „Wann ist Unterricht?“ → „Alles bereit“.
- Intro-Folie 4 und Warnungstexte ohne Eltern.
- Tests: 27 grün (u. a. „Ausschalten gilt erst nach der folgenden Woche und lässt sich zurücknehmen“,
  Stichtag-Berechnung, Übernahme der Änderung am Stichtag).

## 12.12.2026, Umbau: Keine Zeit ist jetzt nur noch der Schul-Modus

Auf deinen Wunsch („der schulmodus soll das einzige der app sein“) habe ich alles entfernt, was nicht zur
Schul-Idee gehört. **Gesichert:** Der komplette Stand davor liegt auf GitHub im Zweig `vor-schulmodus-umbau`
(Commit 2ba8ce4). Von dort lässt sich jederzeit alles zurückholen.

**Entfernt**
- Apps auswählen, Ausnahme-Apps, Tageslimit / Wochenguthaben, Sperrfrist der Einstellungen
- Tickets, Zeit-Konto, Übertrag ungenutzter Zeit, eigene Zeit für einzelne Apps und deren Verlängerung
- Notfall per E-Mail samt Server (Ordner `supabase/`, Eltern-Seite `eltern-seite/`, EINRICHTUNG-EMAIL.md)
  und die Eltern-Zeit vor Ort
- Name/Spitzname und Eltern-E-Mail bei der Einrichtung, Anzeige „Zeit pro App“
- Android: Zählen der Minuten pro App, Gesamtlimit, App-Liste; iPhone: Limit-Überwachung und Tickets

**Behalten, weil es zur Schule passt**
- Eltern-Code (4–8 Ziffern): Ohne ihn könnte das Kind den Schul-Modus einfach ausschalten.
- Schutz gegen Tricks: verstellte Uhr, Schutz vor dem Löschen, Warnung bei fehlender Berechtigung.
- Intro-Folien (neu getextet) und das Design.

**Neu bzw. umgebaut**
- Einrichtung in 4 Schritten: Erlaubnis → Eltern-Code → „Wann ist Unterricht?“ (WebUntis-Link oder feste
  Schulzeiten, Weiter erst, wenn Zeiten da sind) → „Alles bereit“ mit „Schul-Modus starten“.
- Übersicht „Schule“: groß „Unterricht.“ (mit Fortschritt bis Schulschluss), „Frei.“, „Ausgesetzt.“ oder „Aus.“,
  darunter die nächsten Sperrzeiten, Hinweis „Telefon und Notruf gehen immer“, Eltern-Bereich.
- Eltern-Bereich: Schul-Modus ein/aus, **„Für heute aussetzen“** (Krankheit, Ausflug; ab morgen gilt er wieder),
  Zeiten ändern. Das ersetzt die alte Notfall-Freigabe.
- Android-Sperrbildschirm: „Unterricht – bis 13:15 Uhr“, mit Knopf „Telefon“ statt „Ticket / Notfall“.
- iPhone-Sperrbildschirm: „Unterricht“ in Kirsch statt „Keine Zeit mehr“.
- Startbildschirm: Slogan „Unterricht ist handyfrei.“
- Ist der Schul-Modus aus, beendet Android den Hintergrund-Dienst ganz.

**Hinweise**
- Gespeicherte Daten aus der alten Version werden nicht übernommen; nach dem Update richtet man die App neu ein.
- Neuer Android- und iPhone-Code, auf einem echten Handy noch nicht getestet (Kotlin kompiliert).
- Tests: 27 grün (Einrichtung mit Stundenplan und festen Zeiten, Unterricht auf der Übersicht, Eltern-Bereich
  mit Aussetzen und Ausschalten, Stundenplan lesen, Uhr-Schutz, Android-Adapter).

## 12.12.2026, Schul-Modus mit WebUntis-Stundenplan

Neu: Während des Unterrichts sind **alle Apps gesperrt**, bis der Unterricht vorbei ist. Telefon und Notruf gehen
immer. Eingestellt wird das im **Eltern-Bereich** (nur mit Bildschirmcode), damit das Kind es nicht ausschalten kann.

**Wie die Zeiten in die App kommen**
- **Stundenplan aus WebUntis:** Jeder Schüler kann in WebUntis (im Browser) im eigenen Profil unter „Freigaben“
  seinen Kalender veröffentlichen und bekommt einen privaten iCal-Link. Den fügt man in Keine Zeit ein. Die App lädt
  den Plan alle 2 Stunden neu (wenn sie geöffnet wird) und merkt sich den letzten Stand, falls kein Internet da ist.
- **Feste Schulzeiten** als Ersatz: Schultage (Mo–Sa) sowie Beginn und Ende wählen.

**Regeln**
- Ausgefallene Stunden sind frei (z. B. fällt die 1. Stunde aus, beginnt die Sperre zur 2. Stunde).
- Kurze Pausen zwischen zwei Stunden bleiben gesperrt, Lücken ab 45 Minuten (Freistunde, Mittagspause) sind frei.
- Während des Unterrichts gibt es keine Tickets.
- Android: Frei bleiben Telefon (auch Notruf und eingehende Anrufe), Startbildschirm, Einstellungen und Keine Zeit.
  Wer die Uhr verstellt, während der Schul-Modus an ist, bekommt alle Apps gesperrt, bis die Uhr wieder stimmt.
- iPhone: Apple sperrt dafür „alle Apps“ (Block-All-Modus); Telefon und Notruf sperrt Apple grundsätzlich nie.
  Es werden die nächsten 12 Unterrichts-Blöcke an das iPhone gegeben (Apple erlaubt nur 20 Zeiträume gleichzeitig).

**Anzeige**
- Übersicht: neue Karte „Schule“ (während des Unterrichts in Kirsch: „Bis 13:15 Uhr sind alle Apps gesperrt“,
  sonst der nächste Unterricht).
- Eltern-Bereich: Karte „Schul-Modus“ mit eigener Seite (Ein/Aus, Quelle, Link, nächste Sperrzeiten).
- Android-Sperrbildschirm: „Unterricht – Gerade ist Unterricht bis 13:15 Uhr“.
- Vorschau: Knopf „Vorschau: Beispiel-Stundenplan“ lädt einen Testplan (2 Wochen, mit Mittagspause und Ausfall).

**Ehrliche Hürden**
- Der iCal-Link ist der einzige Weg ohne Vertrag mit Untis. Untis schreibt, dass Kalender-Abos für Schüler von der
  Schule extra bestellt werden müssen; nicht jede Schule hat das an. Wie vollständig Ausfälle im iCal stehen, hängt von
  der Schule ab (die App erkennt „abgesagt“ und Wörter wie „entfällt“).
- Für Schulen als Kunden (alle Schüler auf einmal, Vertretungen sofort) braucht es die offizielle Untis-Schnittstelle
  für Partner. Dafür muss man Integrationspartner von Untis werden, und jede Schule muss die Verbindung freischalten
  (Datenschutz-Vertrag). Die inoffizielle Anmeldung mit Benutzername und Passwort habe ich bewusst NICHT eingebaut.
- Der Plan wird nur aktualisiert, wenn die App geöffnet wird (bis zu 14 Tage im Voraus liegen die Zeiten auf dem
  Handy). Eine Änderung am selben Morgen kommt also erst an, wenn Keine Zeit einmal geöffnet wurde.
- Neuer Android- und iPhone-Code, noch nicht auf einem echten Handy getestet.

Dateien: src/logic/school.ts (neu), src/screens/schoolSync.ts (neu), src/screens/SchoolMode.tsx (neu),
ParentOptions.tsx, Dashboard.tsx, storage.ts, platform/*.ts, SchoolGuard.kt (neu), BlockerService.kt,
BlockActivity.kt, ScreenTimeAndroidModule.kt. Tests: 79 grün (neu: Stundenplan lesen, Pausen/Freistunden/Ausfälle,
Laden und Zwischenspeicher, Schul-Modus im Eltern-Bereich).

## 12.12.2026, Kundentest: ehrliches Urteil, Fehler und Lücken geschlossen

Ich habe die App wie ein Kunde komplett durchgespielt (Intro, alle 10 Einrichtungsschritte, Übersicht, Ticket,
Notfall, Eltern-Bereich) und dabei versucht, sie als Kind auszutricksen.

**Was gut ist**
- Der Ablauf ist klar: ein Schritt pro Bildschirm, immer ein Hauptknopf, verständliche Sprache ohne Fachwörter.
- Tickets ohne Code, Notfall per E-Mail und Eltern-Code am Handy decken die echten Alltagssituationen ab.
- Die Sperrfrist (erst nach der Folgewoche ändern) verhindert spontanes Lockern.
- Das neue Design wirkt ruhig und hochwertig, nicht mehr wie eine Vorlage.

**Gefundene Lücken und was ich geändert habe**
1. **Uhrzeit verstellen (Android).** Wer automatische Uhrzeit ausschaltet und das Datum auf morgen stellt, bekam
   sofort neue Zeit. Jetzt vergleicht das Handy die Uhrzeit mit der Zeit seit dem Einschalten (die lässt sich nicht
   verstellen). Wird die Uhr oder Zeitzone von Hand verstellt, bleiben alle begrenzten Apps gesperrt, bis die
   automatische Uhrzeit wieder an ist. Das gilt auch nach einem Neustart. Sperrbildschirm und Benachrichtigung sagen,
   was los ist. (Neu: ClockGuard.kt, BlockerService.kt, BlockActivity.kt)
2. **Tickets durch Uhr-Tricks (alle Geräte).** Uhr eine Woche vor, Tickets „neu“, Uhr zurück: ging bisher. Die App
   merkt sich jetzt die späteste Uhrzeit, die sie je gesehen hat. Ist die Uhr dahinter zurückgestellt, gibt es keine
   Tickets und keine gesparte Zeit, bis die echte Zeit wieder aufgeholt hat. Auf der Übersicht steht ein Hinweis.
   (Neu: src/screens/clock.ts, clockWentBack in rules.ts)
3. **App einfach löschen (Android).** Neuer dritter Erlaubnis-Schritt „Schutz vor dem Löschen“: Keine Zeit wird
   Geräteadministrator. Dann lässt sie sich nicht mehr mit einem Tipp deinstallieren, man muss den Schutz erst in den
   Einstellungen ausschalten. Passiert das, merkt sich die App das und zeigt auf der Übersicht „Schutz ausgeschaltet“.
   (Neu: ProtectionAdmin.kt, res/xml/keinezeit_device_admin.xml, Eintrag im AndroidManifest)
4. **Zusammenfassung doppelt.** Bei „Alles bereit?“ standen Ausnahme-Apps auch unter „Begrenzte Apps“. Behoben.
5. **Erlaubnis-Schritt hieß „Keine Zeit“.** Heißt jetzt „Erst die Erlaubnis“, damit klar ist, worum es geht.

**Was ich bewusst NICHT geändert habe**
- Eine zweite Code-Abfrage am Ende der Einrichtung: Wenn das Kind die App allein einrichtet, kennt es den Code ja
  schon. Das bringt keine Sicherheit, nur einen Schritt mehr. Wichtig ist: **Ein Elternteil muss den Code selbst
  eintippen**, das sollte im Store-Text und auf der Eltern-Seite stehen.

**Ehrliche Grenzen, die eine App allein nicht lösen kann**
- iPhone: keine Minuten pro App, kein Übertrag, keine Einzel-Limits (Apple gibt die Zahlen nicht heraus). Die Uhr
  vorzustellen erkennt nur Android; zurückstellen erkennt die App überall. Für echten Schutz auf dem iPhone sollten
  Eltern zusätzlich den Bildschirmzeit-Code von Apple setzen.
- Android: Wer Nutzungszugriff oder „Über anderen Apps“ wieder entzieht, stoppt die Sperre. Die App warnt dann, kann
  es aber nicht verhindern. „Stopp erzwingen“ in den Einstellungen beendet den Dienst bis zum nächsten Öffnen oder
  Neustart. Videos im Bild-im-Bild können weiterlaufen.
- Geräteadministrator: Google Play prüft solche Apps genauer. Vor der Veröffentlichung im Play Store muss geklärt
  werden, ob das erlaubt ist (sonst den Schritt wieder herausnehmen; der Rest funktioniert ohne).
- Wirklich wasserdicht wird es nur mit Google Family Link bzw. Apples Familienfreigabe zusammen.

**Mein Urteil als Kunde:** Für Jugendliche, die selbst weniger am Handy sein wollen, ist die App jetzt gut und
ehrlich. Gegen ein Kind, das sie mit aller Kraft austricksen will, hilft sie auf Android deutlich besser als vorher,
ist aber ohne Family Link nicht unknackbar.

- Tests: 66 grün (neu: Uhrzeit-Schutz, Schutz-Schritt, Warnungen). Kotlin kompiliert (außer dem Expo-Modul, das
  nur im echten Build geprüft wird). Der Android-Teil ist neu und muss in einer neuen APK getestet werden.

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
