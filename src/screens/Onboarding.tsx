import React, { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { Dialog } from '../dialog';
import { formatClock, formatWhen } from '../logic/school';
import type { Runtime } from '../platform/runtime';
import type { PermissionStep } from '../platform/types';
import { storage } from '../storage';
import { Button, Card, CheckDot, Chips, colors, fonts, Screen, styles } from '../ui';
import { SchoolMode } from './SchoolMode';
import { syncSchool } from './schoolSync';

type Step = 'permissions' | 'school' | 'confirm';
const ORDER: Step[] = ['permissions', 'school', 'confirm'];

/**
 * Einrichtung in drei Schritten: Erlaubnis, Unterrichtszeiten, Start.
 * Später lassen sich die Zeiten nur mit Verzögerung ändern (nach Ablauf der folgenden Woche).
 */
export function Onboarding({ runtime, onDone }: { runtime: Runtime; onDone: () => Promise<void> | void }) {
  const [step, setStep] = useState<Step>('permissions');

  const index = ORDER.indexOf(step);
  const next = () => setStep(ORDER[Math.min(index + 1, ORDER.length - 1)]);
  const back = () => setStep(ORDER[Math.max(index - 1, 0)]);
  const common = { step: index + 1, totalSteps: ORDER.length };

  switch (step) {
    case 'permissions':
      return <PermissionsStep {...common} runtime={runtime} onNext={next} />;

    case 'school':
      return <SchoolMode runtime={runtime} variant="setup" {...common} onClose={next} onBack={back} />;

    case 'confirm':
      return <ConfirmStep {...common} runtime={runtime} onBack={back} onStart={() => onDone()} />;
  }
}

function ConfirmStep({
  step,
  totalSteps,
  runtime,
  onBack,
  onStart,
}: {
  step: number;
  totalSteps: number;
  runtime: Runtime;
  onBack: () => void;
  onStart: () => Promise<void> | void;
}) {
  const [summary, setSummary] = useState<{ source: string; next: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const now = new Date();
      const r = await syncSchool(runtime.adapter, now, { demo: runtime.demo });
      const first = r.blocks[0];
      setSummary({
        source: r.school.source === 'webuntis' ? 'Stundenplan aus WebUntis' : 'Feste Schulzeiten',
        next: first ? `${formatWhen(first.start, now)} bis ${formatClock(first.end)}` : 'keine',
      });
    })();
  }, [runtime]);

  const start = async () => {
    setSaving(true);
    try {
      await onStart();
    } catch (e: any) {
      setSaving(false);
      Dialog.alert('Das hat nicht geklappt', String(e?.message ?? e));
    }
  };

  return (
    <Screen
      step={step}
      totalSteps={totalSteps}
      title="Alles bereit"
      subtitle="Ab jetzt sind während des Unterrichts alle Apps gesperrt."
      footer={
        <>
          <Button label="Schul-Modus starten" onPress={start} loading={saving} disabled={!summary} />
          <Button label="Zurück" variant="ghost" onPress={onBack} disabled={saving} />
        </>
      }
    >
      <Card>
        {[
          ['Unterrichtszeiten', summary?.source ?? '…'],
          ['Nächster Unterricht', summary?.next ?? '…'],
          ['Immer frei', 'Telefon und Notruf'],
          ['Später ändern', 'gilt erst nach Ablauf der folgenden Woche'],
        ].map(([k, v], i) => (
          <View key={k} style={[local.row, i > 0 && local.rowLine]}>
            <Text style={styles.muted}>{k}</Text>
            <Text style={local.summaryValue}>{v}</Text>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

function PermissionsStep({
  step,
  totalSteps,
  runtime,
  onNext,
}: {
  step: number;
  totalSteps: number;
  runtime: Runtime;
  onNext: () => void;
}) {
  const [steps, setSteps] = useState<PermissionStep[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setSteps(await runtime.adapter.getPermissionSteps());
  }, [runtime]);

  useEffect(() => {
    refresh();
    // Nach der Rückkehr aus den Systemeinstellungen neu prüfen
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);

  const allGranted = !!steps && steps.every((s) => s.granted);

  const request = async (key: string) => {
    setBusy(key);
    try {
      await runtime.adapter.requestPermission(key);
    } catch (e: any) {
      Dialog.alert('Zugriff nicht erteilt', String(e?.message ?? e));
    } finally {
      setBusy(null);
      refresh();
    }
  };

  return (
    <Screen
      step={step}
      totalSteps={totalSteps}
      title="Erst die Erlaubnis"
      subtitle="Damit Keine Zeit während des Unterrichts die Apps sperren kann, braucht sie zuerst diese Erlaubnis."
      footer={<Button label="Weiter" onPress={onNext} disabled={!allGranted} />}
    >
      {steps?.map((s) => (
        <Card key={s.key}>
          <View style={local.choiceHead}>
            <Text style={local.permTitle}>{s.title}</Text>
            <CheckDot on={s.granted} />
          </View>
          <Text style={[styles.muted, local.permText]}>{s.description}</Text>
          {!s.granted && <Button label="Erlauben" onPress={() => request(s.key)} loading={busy === s.key} />}
        </Card>
      ))}
    </Screen>
  );
}

const local = StyleSheet.create({
  pickTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.text, marginBottom: 12 },
  codeTitle: { fontFamily: fonts.display, fontSize: 24, lineHeight: 29, letterSpacing: -0.7, color: colors.text, marginTop: 14 },
  codeIntro: { marginTop: 6, marginBottom: 18 },
  codeLabel: { fontFamily: fonts.bold, fontSize: 15, color: colors.text, textAlign: 'center', marginTop: 6 },
  codeError: { fontFamily: fonts.semibold, color: colors.danger, fontSize: 14, textAlign: 'center', marginVertical: 10 },
  error: { fontFamily: fonts.semibold, color: colors.danger, marginTop: -10, marginBottom: 14, fontSize: 14 },
  permTitle: { fontFamily: fonts.bold, fontSize: 17, color: colors.text, flex: 1 },
  permText: { marginTop: 6, marginBottom: 14 },
  choice: {
    backgroundColor: colors.card,
    borderRadius: 26,
    padding: 24,
    borderWidth: 2,
    borderColor: colors.card,
    marginBottom: 12,
  },
  choiceOn: { borderColor: colors.primary },
  choiceHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  choiceTitle: { fontFamily: fonts.display, fontSize: 21, lineHeight: 26, letterSpacing: -0.6, color: colors.text, flex: 1 },
  choiceText: { marginTop: 8 },
  limitRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 32 },
  round: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundText: { fontFamily: fonts.medium, color: colors.primary, fontSize: 26, marginTop: -2 },
  limitValue: { alignItems: 'center', flex: 1 },
  limitPer: { fontFamily: fonts.semibold, fontSize: 14, color: colors.beigeDeep, marginTop: 4 },
  row: { paddingVertical: 14 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  summaryValue: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text, marginTop: 4 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkMark: { fontFamily: fonts.bold, color: colors.onPrimary, fontSize: 15 },
});
