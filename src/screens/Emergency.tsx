import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { Dialog } from '../dialog';
import { PARENT_MINUTE_OPTIONS } from '../logic/parentCode';
import { addCredit, formatMinutesDe, normalizeTickets, periodEnd, Settings } from '../logic/rules';
import { DEMO_CODE } from '../platform/demo';
import type { Runtime } from '../platform/runtime';
import { CodeLock } from '../pin';
import type { RemoteStatus } from '../remote';
import { storage } from '../storage';
import { Button, Card, Chips, colors, Field, fonts, Screen, styles } from '../ui';
import { makePlan } from './plan';
import { syncRemote, SyncResult } from './remoteSync';

const POLL_MS = 15_000;

/**
 * Notfall: zwei Wege zu mehr Zeit.
 * 1. Per E-Mail fragen: Die Eltern entscheiden von überall, die Zeit kommt von selbst an.
 * 2. Elternteil ist da: Minuten wählen, Elternteil gibt den Bildschirmcode ein.
 */
export function Emergency({
  runtime,
  settings,
  onClose,
}: {
  runtime: Runtime;
  settings: Settings;
  onClose: () => void;
}) {
  const [minutes, setMinutes] = useState(30);
  const [wanted, setWanted] = useState(30);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [askCode, setAskCode] = useState(false);
  const [pending, setPending] = useState<RemoteStatus['pending']>(null);
  const [waiting, setWaiting] = useState(0);
  const [checking, setChecking] = useState(false);
  const remoteReady = runtime.remote.enabled && !!settings.parentEmail;
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

  const showResult = useCallback(
    (r: SyncResult) => {
      if (r.applied > 0) {
        Dialog.alert('Zeit ist da', `Deine Eltern haben dir ${formatMinutesDe(r.applied)} geschenkt.`, [
          { text: 'OK', onPress: onClose },
        ]);
      } else if (r.denied > 0) {
        Dialog.alert('Leider nein', 'Deine Eltern haben deine Anfrage abgelehnt. Deine Tickets kannst du trotzdem einlösen.');
      }
    },
    [onClose],
  );

  const check = useCallback(
    async (manual = false) => {
      if (!remoteReady) return;
      if (manual) setChecking(true);
      try {
        const r = await syncRemote(runtime, settings);
        if (!r || !mounted.current) return;
        setPending(r.pending);
        setWaiting(r.waiting);
        showResult(r);
      } catch (e: any) {
        if (manual) Dialog.alert('Das hat nicht geklappt', String(e?.message ?? e));
      } finally {
        if (mounted.current) setChecking(false);
      }
    },
    [remoteReady, runtime, settings, showResult],
  );

  // Beim Öffnen und regelmäßig nach einer Antwort schauen
  useEffect(() => {
    check();
    const timer = setInterval(() => check(), POLL_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [check]);

  const limitReached = async () => {
    const date = new Date();
    const tickets = normalizeTickets(await storage.loadTickets(), date);
    const credits = await storage.loadCredits();
    return runtime.adapter.isLimitReached(makePlan(settings, tickets, credits, date));
  };

  const timeStillRunning = () =>
    Dialog.alert('Die Zeit läuft noch', 'Um mehr Zeit kannst du erst bitten, wenn deine Zeit aufgebraucht ist.');

  const sendRequest = async () => {
    setSending(true);
    try {
      if (!(await limitReached())) return timeStillRunning();
      await runtime.remote.request({
        parentEmail: settings.parentEmail,
        childName: settings.childName,
        wantedMinutes: wanted,
        message,
        expiresAt: periodEnd(settings.mode, new Date()),
      });
      setMessage('');
      setPending({ id: '', wantedMinutes: wanted, createdAt: new Date().toISOString() });
      Dialog.alert(
        'Anfrage verschickt',
        'Deine Eltern bekommen jetzt eine E-Mail. Sobald sie antworten, kommt die Zeit von selbst auf dein Handy.',
      );
    } catch (e: any) {
      Dialog.alert('Das hat nicht geklappt', String(e?.message ?? e));
    } finally {
      setSending(false);
    }
  };

  // Vor Ort: erst prüfen, ob die Zeit wirklich aufgebraucht ist, dann den Bildschirmcode verlangen.
  const start = async () => {
    setBusy(true);
    try {
      if (!(await limitReached())) return timeStillRunning();
      setAskCode(true);
    } catch (e: any) {
      Dialog.alert('Das hat nicht geklappt', String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  };

  const grant = async () => {
    setAskCode(false);
    setBusy(true);
    try {
      const date = new Date();
      const tickets = normalizeTickets(await storage.loadTickets(), date);
      const credits = await storage.loadCredits();
      const newCredits = addCredit(settings.mode, credits, minutes, date);
      await runtime.adapter.grantBonus(makePlan(settings, tickets, newCredits, date), minutes);
      await storage.saveCredits(newCredits);
      Dialog.alert('Zeit überwiesen', `${formatMinutesDe(minutes)} wurden deinem Guthaben gutgeschrieben.`, [
        { text: 'OK', onPress: onClose },
      ]);
    } catch (e: any) {
      Dialog.alert('Das hat nicht geklappt', String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  };

  if (askCode) {
    return (
      <CodeLock
        title={`${formatMinutesDe(minutes)} hinzufügen`}
        subtitle="Ein Elternteil gibt jetzt den Bildschirmcode ein."
        demoCode={runtime.demo ? DEMO_CODE : undefined}
        onVerified={grant}
        onCancel={() => setAskCode(false)}
      />
    );
  }

  const until = settings.mode === 'weekly' ? 'der Woche' : 'des Tages';
  const sentAt = pending ? new Date(pending.createdAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '';

  return (
    <Screen
      eyebrow="Notfall"
      title="Mehr Zeit von deinen Eltern"
      subtitle="Frag sie per E-Mail, oder gib das Handy einem Elternteil, das gerade da ist."
      footer={<Button label="Zurück" variant="ghost" onPress={onClose} />}
    >
      <Card>
        <Text style={local.title}>Per E-Mail fragen</Text>
        {!remoteReady ? (
          <Text style={styles.muted}>
            {settings.parentEmail
              ? 'Der E-Mail-Dienst ist in dieser Version noch nicht eingerichtet.'
              : 'Es ist noch keine E-Mail-Adresse eines Elternteils hinterlegt.'}
          </Text>
        ) : pending ? (
          <>
            <Text style={[styles.muted, local.mb]}>
              Deine Bitte um {formatMinutesDe(pending.wantedMinutes)} ist seit {sentAt} Uhr bei {settings.parentEmail}.
              Sobald deine Eltern antworten, kommt die Zeit von selbst.
            </Text>
            <Button label="Nach Antwort schauen" variant="secondary" onPress={() => check(true)} loading={checking} />
            {runtime.simulateParentAnswer && (
              <View style={local.demo}>
                <Text style={local.demoLabel}>Vorschau: so, als würden die Eltern antworten</Text>
                <Button
                  label="Eltern schenken 30 Min."
                  variant="primary"
                  onPress={() => {
                    runtime.simulateParentAnswer!(30);
                    check(true);
                  }}
                />
                <Button
                  label="Eltern lehnen ab"
                  variant="ghost"
                  onPress={() => {
                    runtime.simulateParentAnswer!(null);
                    check(true);
                  }}
                />
              </View>
            )}
          </>
        ) : (
          <>
            <Text style={[styles.muted, local.mb]}>
              Deine Eltern bekommen eine E-Mail und entscheiden von überall, wie viel Zeit du bekommst.
            </Text>
            {waiting > 0 && (
              <Text style={[styles.text, local.mb]}>
                {formatMinutesDe(waiting)} von deinen Eltern warten schon auf dich. Sie werden frei, sobald deine Zeit
                aufgebraucht ist.
              </Text>
            )}
            <Text style={styles.label}>Wie viel möchtest du?</Text>
            <Chips options={PARENT_MINUTE_OPTIONS} value={wanted} onChange={setWanted} format={formatMinutesDe} />
            <Field
              label="Nachricht (freiwillig)"
              value={message}
              onChangeText={setMessage}
              maxLength={200}
              placeholder="Wofür brauchst du die Zeit?"
            />
            <Button label="Anfrage per E-Mail senden" onPress={sendRequest} loading={sending} />
          </>
        )}
      </Card>

      <Card>
        <Text style={local.title}>Ein Elternteil ist da</Text>
        <Text style={[styles.muted, local.mb]}>Mit dem Bildschirmcode. Die Zeit gilt bis zum Ende {until}.</Text>
        <Chips options={PARENT_MINUTE_OPTIONS} value={minutes} onChange={setMinutes} format={formatMinutesDe} />
        <Button label={`${formatMinutesDe(minutes)} hinzufügen`} variant="secondary" onPress={start} loading={busy} />
        {runtime.adapter.supportsAppDetails && (
          <Text style={[styles.muted, local.mb]}>
            Ist nur die eigene Zeit einer einzelnen App aufgebraucht, kann ein Elternteil sie auf der Übersicht unter
            „Zeit für einzelne Apps festlegen“ mit dem Code verlängern.
          </Text>
        )}
      </Card>
    </Screen>
  );
}

const local = StyleSheet.create({
  mb: { marginBottom: 16 },
  title: { fontFamily: fonts.display, fontSize: 32, lineHeight: 34, letterSpacing: -0.4, color: colors.text, marginBottom: 8 },
  demo: { marginTop: 20, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  demoLabel: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 1.6, textTransform: 'uppercase', color: colors.beigeDeep, marginBottom: 12 },
});
