# Mehr Zeit per E-Mail einrichten

So funktioniert es: Das Kind tippt im Notfall auf „Anfrage per E-Mail senden“. Der Server (Supabase)
schickt über euer GMX-Konto eine E-Mail an das Elternteil. Darin ist ein Link zur Eltern-Seite (Netlify).
Dort wählt das Elternteil die Minuten, egal wo es ist. Die App holt die Antwort ab und schreibt die Zeit gut,
sobald die eigene Zeit des Kindes aufgebraucht ist.

Dauer: etwa 30 Minuten. Alles ist kostenlos.

## 1. GMX-Konto (Absender)

1. Auf gmx.net ein neues, kostenloses Konto anlegen, zum Beispiel `keinezeit.app@gmx.de`.
2. In GMX: **E-Mail → Einstellungen → POP3/IMAP Abruf** öffnen und
   „Senden und Empfangen von E-Mails via externe Software (POP3/IMAP/SMTP)“ **einschalten**.
3. Adresse und Passwort bereithalten. Bei Zwei-Faktor-Anmeldung ein **Anwendungspasswort** erstellen und das nehmen.

Hinweis: Der Server verschickt über `mail.gmx.net`, Port **465** (SSL). Port 587 ist bei Supabase gesperrt.
GMX begrenzt, wie viele Mails ein Konto pro Tag schicken darf. Für den Anfang reicht das. Wenn viele Familien
die App nutzen, sollte später ein eigener Mail-Dienst mit eigener Domain her.

## 2. Supabase (Server und Datenbank)

1. Auf supabase.com ein Konto anlegen und ein neues Projekt erstellen (Region: Frankfurt).
2. Im Projektordner `keine-zeit` am Computer (Node.js muss installiert sein):

```bash
npx supabase login
npx supabase link --project-ref <PROJEKT-ID>      # steht in der Supabase-Adresse
npx supabase db push                              # legt die Tabellen an
npx supabase functions deploy keinezeit --no-verify-jwt
```

3. Geheimnisse setzen (Werte aus Schritt 1 und 3 einsetzen):

```bash
npx supabase secrets set \
  SMTP_HOST=mail.gmx.net SMTP_PORT=465 \
  SMTP_USER=keinezeit.app@gmx.de SMTP_PASS='<GMX-PASSWORT>' \
  MAIL_FROM='Keine Zeit <keinezeit.app@gmx.de>' \
  PARENT_PAGE_URL=https://<DEINE-SEITE>.netlify.app/
```

Die Adresse der Funktion ist dann: `https://<PROJEKT-ID>.supabase.co/functions/v1/keinezeit`

## 3. Netlify (Eltern-Seite)

1. In `eltern-seite/config.js` die Adresse der Funktion aus Schritt 2 eintragen.
2. Auf app.netlify.com/drop den ganzen Ordner `eltern-seite` in das Fenster ziehen.
3. Netlify zeigt die Adresse, zum Beispiel `https://keine-zeit-eltern.netlify.app/`.
   Diese als `PARENT_PAGE_URL` setzen (Schritt 2.3, Befehl einfach noch einmal ausführen).

## 4. App verbinden

`.env.example` kopieren nach `.env` und die Adresse der Funktion eintragen. Beim nächsten Build ist
„Mehr Zeit per E-Mail“ aktiv. Ohne `.env` blendet die App den E-Mail-Teil aus, der Bildschirmcode
funktioniert weiter.

## Testen

```bash
curl -X POST https://<PROJEKT-ID>.supabase.co/functions/v1/keinezeit \
  -H 'content-type: application/json' \
  -d '{"action":"register","parentEmail":"<deine-adresse>","childName":"Test"}'
```

Antwortet der Server mit `deviceId` und `deviceSecret`, läuft alles.

## Sicherheit

- Der Link in der E-Mail gilt nur für eine Anfrage und nur bis zum Ende des Tages (bzw. der Woche).
- Jede Anfrage kann nur einmal beantwortet werden.
- Gespeichert werden nur Prüfsummen der Schlüssel, nicht die Schlüssel selbst.
- Höchstens eine Anfrage alle 10 Minuten, höchstens 10 am Tag.
- Für den App Store braucht ihr eine Datenschutzerklärung, weil die Eltern-Adresse auf dem Server liegt.

## Tests des Servers

```bash
npx deno test supabase/functions/keinezeit/handler.test.ts
```
