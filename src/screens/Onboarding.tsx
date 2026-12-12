import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { CODE_LENGTH, CODE_LENGTH_OPTIONS, isValidCode } from '../logic/parentCode';
import { APP_LIMIT_OPTIONS, effectiveAppLimits, upsertAppLimits } from '../logic/parentOptions';
import { storage } from '../storage';
import {
  AppSelection,
  bonusMinutesForPeriod,
  clampLimit,
  computeLockedUntil,
  createSettings,
  formatDayDe,
  formatLastLockedDayDe,
  formatMinutesDe,
  isValidEmail,
  LIMIT_RANGE,
  Mode,
  Settings,
  TICKET_COUNT_OPTIONS,
  TICKET_MINUTE_OPTIONS,
  TICKET_MINUTES,
  TICKETS_PER_WEEK,
} from '../logic/rules';
import { DEMO_CHILD_NAME, DEMO_CODE, DEMO_PARENT_EMAIL, DEMO_SELECTION } from '../platform/demo';
import { PinPad } from '../pin';
import type { Runtime } from '../platform/runtime';
import type { AppLimit, PermissionStep } from '../platform/types';
import { BigTime, Button, Card, CheckDot, Chips, colors, Field, fonts, Screen, styles, TicketIcons, WarningBox } from '../ui';
import { Dialog } from '../dialog';

type Step = 'name' | 'permissions' | 'parent' | 'mode' | 'apps' | 'exceptions' | 'limit' | 'appLimits' | 'tickets' | 'confirm';
const ORDER: Step[] = ['name', 'permissions', 'parent', 'mode', 'apps', 'exceptions', 'limit', 'appLimits', 'tickets', 'confirm'];

/** "Ohne" = kein eigenes Limit */
const APP_LIMIT_CHOICES = [0, ...APP_LIMIT_OPTIONS];

/** Alle gewählten Apps (begrenzte und Ausnahmen), jede nur einmal */
function appsOf(selection: AppSelection | null, exceptions: AppSelection | null): { id: string; label: string; exception: boolean }[] {
  const out = new Map<string, { id: string; label: string; exception: boolean }>();
  const add = (sel: AppSelection | null, exception: boolean) =>
    (sel?.packages ?? []).forEach((id, i) => {
      const label = sel?.labels?.[i] ?? id;
      out.set(id, { id, label, exception });
    });
  add(selection, false);
  add(exceptions, true);
  return [...out.values()];
}

const periodWord = (mode: Mode) => (mode === 'weekly' ? 'pro Woche' : 'pro Tag');

export function Onboarding({
  runtime,
  initial,
  onDone,
}: {
  runtime: Runtime;
  /** Bisherige Einstellungen, wenn nach Ablauf der Sperre neu eingestellt wird */
  initial?: Settings | null;
  onDone: (settings: Settings, parentCode: string) => Promise<void> | void;
}) {
  const [step, setStep] = useState<Step>('name');
  // In der Vorschau ist alles vorausgefüllt, damit man ohne Eingaben durchklicken kann.
  const demo = runtime.demo;
  const [code, setCode] = useState(demo ? DEMO_CODE : '');
  const [parentEmail, setParentEmail] = useState(initial?.parentEmail ?? (demo ? DEMO_PARENT_EMAIL : ''));
  const [childName, setChildName] = useState(initial?.childName ?? (demo ? DEMO_CHILD_NAME : ''));
  const [mode, setMode] = useState<Mode>(initial?.mode ?? 'daily');
  const [selection, setSelection] = useState<AppSelection | null>(initial?.selection ?? (demo ? DEMO_SELECTION : null));
  const [exceptions, setExceptions] = useState<AppSelection | null>(initial?.exceptions ?? null);
  const [limit, setLimit] = useState<number>(initial?.limitMinutes ?? LIMIT_RANGE.daily.initial);
  const [ticketCount, setTicketCount] = useState<number>(initial?.ticketsPerWeek ?? TICKETS_PER_WEEK);
  const [ticketMinutes, setTicketMinutes] = useState<number>(initial?.ticketMinutes ?? TICKET_MINUTES);

  const [appLimits, setAppLimits] = useState<AppLimit[]>([]);
  useEffect(() => {
    storage.loadParentOptions().then((o) => setAppLimits(o.appLimits));
  }, []);
  const setAppLimit = (app: { id: string; label: string }, minutes: number) =>
    setAppLimits((cur) => (minutes > 0 ? upsertAppLimits(cur, [app], minutes) : cur.filter((l) => l.id !== app.id)));

  const index = ORDER.indexOf(step);
  const next = () => setStep(ORDER[Math.min(index + 1, ORDER.length - 1)]);
  const back = () => setStep(ORDER[Math.max(index - 1, 0)]);
  const common = { step: index + 1, totalSteps: ORDER.length };
  const backButton = <Button label="Zurück" variant="ghost" onPress={back} />;

  const chooseMode = (m: Mode) => {
    if (m !== mode) setLimit(LIMIT_RANGE[m].initial);
    setMode(m);
  };

  switch (step) {
    case 'name':
      return (
        <Screen
          {...common}
          eyebrow="Willkommen"
          title="Wie heißt du?"
          subtitle="Dein Name oder ein Spitzname. So spricht dich die App an."
          footer={<Button label="Weiter" onPress={next} disabled={childName.trim().length === 0} />}
        >
          <Field
            label="Dein Name oder Spitzname"
            value={childName}
            onChangeText={setChildName}
            autoCapitalize="words"
            autoCorrect={false}
            maxLength={40}
            placeholder="z. B. Lena oder Lenchen"
          />
        </Screen>
      );

    case 'permissions':
      return <PermissionsStep {...common} runtime={runtime} onNext={next} />;

    case 'parent': {
      const emailOk = isValidEmail(parentEmail);
      return (
        <Screen
          {...common}
          title="Ein Elternteil hilft mit"
          subtitle={
            demo
              ? `Vorschau: schon ausgefüllt (Code ${DEMO_CODE}). In der echten App gibt ein Elternteil das hier ein.`
              : 'Bitte gib das Handy jetzt einem Elternteil. Alle Angaben sind Pflicht.'
          }
          footer={
            <>
              <Button label="Weiter" onPress={next} disabled={!isValidCode(code) || !emailOk} />
              {backButton}
            </>
          }
        >
          <Field
            label="E-Mail eines Elternteils"
            hint="Hierhin kommt die Bitte um mehr Zeit. Ihr könnt sie von überall beantworten."
            value={parentEmail}
            onChangeText={setParentEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            placeholder="name@gmx.de"
          />
          {parentEmail.length > 3 && !emailOk && <Text style={local.error}>Bitte eine gültige E-Mail-Adresse eingeben.</Text>}
          <Text style={local.codeTitle}>Bildschirmcode</Text>
          <Text style={[styles.muted, local.codeIntro]}>
            Damit kann ein Elternteil direkt am Handy Zeit geben und später die Einstellungen ändern.
          </Text>
          <SetCode value={code} onChange={setCode} />
        </Screen>
      );
    }

    case 'mode':
      return (
        <Screen
          {...common}
          title="Wie soll die Zeit verteilt werden?"
          footer={
            <>
              <Button label="Weiter" onPress={next} />
              {backButton}
            </>
          }
        >
          <Choice
            selected={mode === 'daily'}
            title="Tageslimit"
            text="Jeden Tag gibt es die gleiche Zeit. Am nächsten Tag geht es wieder bei null los."
            onPress={() => chooseMode('daily')}
          />
          <Choice
            selected={mode === 'weekly'}
            title="Wochenguthaben"
            text="Die Eltern geben eine Zeit für die ganze Woche (Montag bis Sonntag). Du teilst sie dir selbst ein. Ist sie weg, ist sie weg."
            onPress={() => chooseMode('weekly')}
          />
        </Screen>
      );

    case 'apps':
      return (
        <Screen
          {...common}
          title="Welche Apps willst du begrenzen?"
          subtitle="Alle ausgewählten Apps teilen sich zusammen eine Zeit."
          scrollable={runtime.pickerScrollable}
          footer={
            <>
              <Button
                label={selection && selection.count > 0 ? `Weiter (${selection.summary})` : 'Weiter'}
                onPress={next}
                disabled={!selection || selection.count < 1}
              />
              {backButton}
            </>
          }
        >
          <runtime.Picker kind="limited" value={selection} onChange={setSelection} />
        </Screen>
      );

    case 'exceptions':
      return (
        <Screen
          {...common}
          title="Ausnahmen"
          subtitle="Diese Apps laufen ohne Zeitlimit und werden nie gesperrt, z. B. Telefon, Karten oder Schul-Apps. Das ist freiwillig."
          scrollable={runtime.pickerScrollable}
          footer={
            <>
              <Button
                label={exceptions && exceptions.count > 0 ? `Weiter (${exceptions.count} Ausnahmen)` : 'Weiter ohne Ausnahmen'}
                onPress={next}
              />
              {backButton}
            </>
          }
        >
          <runtime.Picker kind="exceptions" value={exceptions} onChange={setExceptions} />
        </Screen>
      );

    case 'limit':
      return (
        <Screen
          {...common}
          title={mode === 'weekly' ? 'Wie viel Zeit pro Woche?' : 'Wie viel Zeit pro Tag?'}
          subtitle={
            mode === 'weekly'
              ? 'So viel Zeit gibt es für die ganze Woche. Danach werden die Apps bis Montag gesperrt.'
              : 'So viel Zeit darfst du die ausgewählten Apps jeden Tag nutzen. Danach werden sie gesperrt.'
          }
          footer={
            <>
              <Button label={`Weiter mit ${formatMinutesDe(limit)} ${periodWord(mode)}`} onPress={next} />
              {backButton}
            </>
          }
        >
          <LimitPicker mode={mode} value={limit} onChange={setLimit} />
        </Screen>
      );

    case 'appLimits': {
      const apps = appsOf(selection, exceptions);
      const supported = runtime.adapter.supportsAppDetails;
      const count = appLimits.filter((l) => apps.some((a) => a.id === l.id)).length;
      return (
        <Screen
          {...common}
          eyebrow="Freiwillig"
          title="Zeit für einzelne Apps"
          subtitle={
            supported
              ? 'Hier kann ein Elternteil für einzelne Apps eine eigene Zeit pro Tag festlegen. Ist sie aufgebraucht, wird nur diese App gesperrt, auch wenn noch gemeinsame Zeit übrig ist.'
              : 'Auf dem iPhone gibt Apple die Minuten pro App nicht an Apps weiter. Eigene Zeiten für einzelne Apps lassen sich dort in den iPhone-Einstellungen unter Bildschirmzeit festlegen.'
          }
          footer={
            <>
              <Button
                label={count > 0 ? `Weiter mit ${count} ${count === 1 ? 'App-Limit' : 'App-Limits'}` : 'Weiter ohne eigene Zeiten'}
                onPress={next}
              />
              {backButton}
            </>
          }
        >
          {supported &&
            apps.map((app) => {
              const current = appLimits.find((l) => l.id === app.id)?.minutes ?? 0;
              return (
                <Card key={app.id}>
                  <Text style={local.pickTitle}>
                    {app.label}
                    {app.exception ? <Text style={styles.muted}>  (Ausnahme)</Text> : null}
                  </Text>
                  <Chips
                    options={APP_LIMIT_CHOICES}
                    value={current}
                    onChange={(m) => setAppLimit(app, m)}
                    format={(m) => (m === 0 ? 'Ohne' : formatMinutesDe(m))}
                  />
                </Card>
              );
            })}
          {supported && (
            <Text style={styles.muted}>
              Das geht auch später jederzeit im Eltern-Bereich, dann auch für weitere Apps.
            </Text>
          )}
        </Screen>
      );
    }

    case 'tickets': {
      const word = ticketCount === 1 ? 'Ticket' : 'Tickets';
      return (
        <Screen
          {...common}
          title={`Du bekommst ${ticketCount} ${word}`}
          subtitle="Für Tage, an denen es mal nicht reicht. Ihr legt selbst fest, wie viele und wie lang."
          footer={
            <>
              <Button label="Verstanden, weiter" onPress={next} />
              {backButton}
            </>
          }
        >
          <TicketIcons left={ticketCount} total={ticketCount} minutes={ticketMinutes} on="bg" />
          <Card>
            <Text style={local.pickTitle}>Wie viele Tickets pro Woche?</Text>
            <Chips
              options={TICKET_COUNT_OPTIONS}
              value={ticketCount}
              onChange={setTicketCount}
              format={(n) => String(n)}
            />
            <Text style={local.pickTitle}>Wie viel Zeit pro Ticket?</Text>
            <Chips
              options={TICKET_MINUTE_OPTIONS}
              value={ticketMinutes}
              onChange={setTicketMinutes}
              format={(m) => `${m} Min.`}
            />
          </Card>
          <Card>
            <Text style={styles.text}>
              • Jede Woche hast du {ticketCount} {word}.{'\n'}• Ist deine Zeit aufgebraucht, kannst du ein Ticket
              einlösen und bekommst {ticketMinutes} Minuten extra.{'\n'}• Du entscheidest selbst, wie du die Tickets
              auf die Woche verteilst.{'\n'}• Am Montag gibt es wieder {ticketCount} neue. Nicht genutzte Tickets
              verfallen.
            </Text>
          </Card>
        </Screen>
      );
    }

    case 'confirm':
      return (
        <ConfirmStep
          {...common}
          runtime={runtime}
          mode={mode}
          selection={selection!}
          exceptions={exceptions}
          code={code}
          ticketCount={ticketCount}
          ticketMinutes={ticketMinutes}
          parentEmail={parentEmail}
          childName={childName}
          limit={limit}
          appLimits={appLimits}
          onBack={back}
          onDone={onDone}
        />
      );
  }
}

function Choice({ selected, title, text, onPress }: { selected: boolean; title: string; text: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={[local.choice, selected && local.choiceOn]}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
    >
      <View style={local.choiceHead}>
        <Text style={local.choiceTitle}>{title}</Text>
        <CheckDot on={selected} />
      </View>
      <Text style={[styles.muted, local.choiceText]}>{text}</Text>
    </Pressable>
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
      subtitle="Damit die App deine Bildschirmzeit begrenzen kann, braucht sie zuerst deine Erlaubnis."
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

function LimitPicker({ mode, value, onChange }: { mode: Mode; value: number; onChange: (v: number) => void }) {
  const r = LIMIT_RANGE[mode];
  const change = (delta: number) => onChange(clampLimit(value + delta, mode));
  return (
    <View>
      <View style={local.limitRow}>
        <Pressable
          style={local.round}
          onPress={() => change(-r.step)}
          disabled={value <= r.min}
          accessibilityRole="button"
          accessibilityLabel={`${r.step} Minuten weniger`}
        >
          <Text style={local.roundText}>−</Text>
        </Pressable>
        <View style={local.limitValue}>
          <BigTime minutes={value} size={60} color={colors.primary} unitColor={colors.muted} align="center" />
          <Text style={local.limitPer}>{periodWord(mode)}</Text>
        </View>
        <Pressable
          style={local.round}
          onPress={() => change(r.step)}
          disabled={value >= r.max}
          accessibilityRole="button"
          accessibilityLabel={`${r.step} Minuten mehr`}
        >
          <Text style={local.roundText}>+</Text>
        </Pressable>
      </View>
      <Chips options={r.presets} value={value} onChange={onChange} format={formatMinutesDe} />
    </View>
  );
}

/** Code festlegen: eingeben, wiederholen, fertig */
function SetCode({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const [stage, setStage] = useState<'enter' | 'repeat' | 'done'>(isValidCode(value) ? 'done' : 'enter');
  const [first, setFirst] = useState('');
  const [entry, setEntry] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [length, setLength] = useState(isValidCode(value) ? value.length : CODE_LENGTH);

  const type = (v: string) => {
    setError(null);
    setEntry(v);
    if (v.length < length) return;
    if (stage === 'enter') {
      if (!isValidCode(v, length)) {
        setError('Bitte nicht überall dieselbe Ziffer verwenden.');
        setEntry('');
        return;
      }
      setFirst(v);
      setEntry('');
      setStage('repeat');
    } else if (v === first) {
      onChange(v);
      setEntry('');
      setStage('done');
    } else {
      setError('Die Codes stimmen nicht überein. Bitte noch einmal.');
      setFirst('');
      setEntry('');
      setStage('enter');
    }
  };

  if (stage === 'done') {
    return (
      <Card>
        <Text style={local.choiceTitle}>Code ist festgelegt</Text>
        <Text style={[styles.muted, local.choiceText]}>
          Nur wer diesen Code kennt, kann Zeit hinzufügen oder später die Einstellungen ändern.
        </Text>
        <Button
          label="Anderen Code festlegen"
          variant="ghost"
          onPress={() => {
            onChange('');
            setStage('enter');
          }}
        />
      </Card>
    );
  }

  return (
    <View>
      {stage === 'enter' && (
        <>
          <Text style={local.pickTitle}>Wie viele Ziffern soll der Code haben?</Text>
          <Chips
            options={CODE_LENGTH_OPTIONS}
            value={length}
            onChange={(n) => {
              setLength(n);
              setEntry('');
              setError(null);
            }}
            format={(n) => `${n} Ziffern`}
          />
        </>
      )}
      <Text style={local.codeLabel}>{stage === 'enter' ? `${length}-stelligen Code eingeben` : 'Code wiederholen'}</Text>
      <Text style={[local.codeError, !error && { opacity: 0 }]}>{error ?? ' '}</Text>
      <PinPad value={entry} onChange={type} length={length} />
      {stage === 'repeat' && (
        <Button
          label="Neu beginnen"
          variant="ghost"
          onPress={() => {
            setFirst('');
            setEntry('');
            setError(null);
            setStage('enter');
          }}
        />
      )}
    </View>
  );
}

/** Begrenzte Apps ohne die Ausnahmen (sonst stünden Ausnahme-Apps in beiden Zeilen) */
function limitedSummary(selection: AppSelection, exceptions: AppSelection | null): string {
  if (!selection.packages || !selection.labels || !exceptions?.packages?.length) return selection.summary;
  const exempt = new Set(exceptions.packages);
  const names = selection.packages.map((p, i) => (exempt.has(p) ? null : selection.labels![i])).filter(Boolean);
  return names.length ? names.join(', ') : 'keine (alle sind Ausnahmen)';
}

function ConfirmStep({
  step,
  totalSteps,
  runtime,
  mode,
  selection,
  exceptions,
  code,
  ticketCount,
  ticketMinutes,
  parentEmail,
  childName,
  limit,
  appLimits,
  onBack,
  onDone,
}: {
  step: number;
  totalSteps: number;
  runtime: Runtime;
  mode: Mode;
  selection: AppSelection;
  exceptions: AppSelection | null;
  code: string;
  ticketCount: number;
  ticketMinutes: number;
  parentEmail: string;
  childName: string;
  limit: number;
  appLimits: AppLimit[];
  onBack: () => void;
  onDone: (s: Settings, pw: string) => Promise<void> | void;
}) {
  const [understood, setUnderstood] = useState(false);
  const [saving, setSaving] = useState(false);
  const lockedUntil = computeLockedUntil(new Date());
  const lastLockedDay = formatLastLockedDayDe(lockedUntil);
  const unlockDay = formatDayDe(lockedUntil);

  const save = async () => {
    setSaving(true);
    try {
      const now = new Date();
      const settings = createSettings(
        {
          mode,
          limitMinutes: limit,
          selection,
          exceptions,
          parentEmail,
          childName,
          ticketsPerWeek: ticketCount,
          ticketMinutes,
        },
        now,
      );
      await runtime.adapter.applyRules({
        mode: settings.mode,
        limitMinutes: settings.limitMinutes,
        selection: settings.selection,
        exceptions: settings.exceptions,
        bonusMinutes: bonusMinutesForPeriod(settings.mode, null, null, now),
      });
      // Eigene Zeiten für einzelne Apps (Eltern-Option, später im Eltern-Bereich änderbar)
      const options = await storage.loadParentOptions();
      const nextOptions = { ...options, appLimits };
      await storage.saveParentOptions(nextOptions);
      await runtime.adapter.setAppLimits(effectiveAppLimits(nextOptions, now));
      await onDone(settings, code);
    } catch (e: any) {
      setSaving(false);
      Dialog.alert('Das hat nicht geklappt', String(e?.message ?? e));
    }
  };

  const confirm = () => {
    Dialog.alert(
      'Wirklich festlegen?',
      `Bis einschließlich ${lastLockedDay} kannst du nichts mehr ändern. Ab ${unlockDay} geht es wieder.`,
      [
        { text: 'Abbrechen', style: 'cancel' },
        { text: 'Ja, festlegen', style: 'destructive', onPress: save },
      ],
    );
  };

  return (
    <Screen
      step={step}
      totalSteps={totalSteps}
      title="Alles bereit?"
      subtitle="Prüfe deine Einstellungen, bevor du sie festlegst."
      footer={
        <>
          <Button label="Einstellungen bestätigen" onPress={confirm} disabled={!understood} loading={saving} />
          <Button label="Zurück" variant="ghost" onPress={onBack} disabled={saving} />
        </>
      }
    >
      <Card>
        {[
          ['Begrenzte Apps', limitedSummary(selection, exceptions)],
          ['Ohne Limit', exceptions && exceptions.count > 0 ? exceptions.summary : 'keine'],
          [mode === 'weekly' ? 'Wochenguthaben' : 'Tageslimit', `${formatMinutesDe(limit)} ${periodWord(mode)}`],
          ['Eigene Zeit für Apps', appLimits.length ? appLimits.map((l) => `${l.label} ${formatMinutesDe(l.minutes)}`).join(', ') : 'keine'],
          ['Tickets', `${ticketCount} pro Woche, je +${ticketMinutes} Min.`],
          ['Mehr Zeit anfragen bei', parentEmail.trim().toLowerCase()],
          ['Bildschirmcode', 'festgelegt'],
        ].map(([k, v], i) => (
          <View key={k} style={[local.row, i > 0 && local.rowLine]}>
            <Text style={styles.muted}>{k}</Text>
            <Text style={local.summaryValue}>{v}</Text>
          </View>
        ))}
      </Card>

      <WarningBox title="Wichtig: Danach ist alles festgelegt">
        Änderungen an diesen Einstellungen sind erst nach Ablauf der folgenden Woche möglich, also frühestens ab{' '}
        {unlockDay}.
      </WarningBox>

      <Pressable
        style={local.checkRow}
        onPress={() => setUnderstood((u) => !u)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: understood }}
      >
        <View style={[local.checkbox, understood && local.checkboxOn]}>
          {understood && <Text style={local.checkMark}>✓</Text>}
        </View>
        <Text style={[styles.text, styles.flex]}>Ich habe verstanden, dass ich das bis dahin nicht ändern kann.</Text>
      </Pressable>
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
