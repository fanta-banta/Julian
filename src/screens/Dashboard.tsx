import React, { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { formatTodayDe } from '../logic/clock';
import { activeBlock, formatClock, formatWhen, nextBlock, SchoolBlock } from '../logic/school';
import { DEMO_CODE } from '../platform/demo';
import type { Runtime } from '../platform/runtime';
import type { TamperWarning } from '../platform/types';
import { CodeLock } from '../pin';
import { Button, Card, colors, fonts, Screen, styles, WarningBox } from '../ui';
import { clockWarnings } from './clock';
import { SchoolMode } from './SchoolMode';
import { SchoolStatus, syncSchool } from './schoolSync';

const REFRESH_MS = 30_000;

/**
 * Übersicht: Ist gerade Unterricht (alle Apps gesperrt) oder frei? Wann ist der nächste Unterricht?
 * Eltern kommen mit dem Code in den Eltern-Bereich (Zeiten ändern, heute aussetzen, ausschalten).
 */
export function Dashboard({ runtime, onResetDemo }: { runtime: Runtime; onResetDemo?: () => void }) {
  const { adapter } = runtime;
  const [now, setNow] = useState(() => new Date());
  const [school, setSchool] = useState<SchoolStatus | null>(null);
  const [missingPermission, setMissingPermission] = useState(false);
  const [tamper, setTamper] = useState<TamperWarning[]>([]);
  const [view, setView] = useState<'main' | 'code' | 'parent'>('main');

  const refresh = useCallback(async () => {
    const current = new Date();
    setNow(current);
    try {
      // Stundenplan aktualisieren und Unterrichtszeiten ans Handy geben
      setSchool(await syncSchool(adapter, current, { demo: runtime.demo }));
    } catch {
      // beim nächsten Aktualisieren erneut
    }
    try {
      const perms = await adapter.getPermissionSteps();
      setMissingPermission(perms.some((p) => !p.granted));
      setTamper(await clockWarnings(adapter, current));
    } catch {
      // Anzeige bleibt beim letzten Stand
    }
  }, [adapter, runtime.demo]);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    const timer = setInterval(refresh, REFRESH_MS);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [refresh]);

  if (view === 'code') {
    return (
      <CodeLock
        title="Eltern-Bereich"
        subtitle="Unterrichtszeiten ändern, heute aussetzen oder den Schul-Modus ausschalten."
        demoCode={runtime.demo ? DEMO_CODE : undefined}
        onVerified={() => setView('parent')}
        onCancel={() => setView('main')}
      />
    );
  }

  if (view === 'parent') {
    return (
      <SchoolMode
        runtime={runtime}
        onClose={() => {
          setView('main');
          refresh();
        }}
      />
    );
  }

  const enabled = school?.school.enabled ?? false;
  const blocks = school?.blocks ?? [];
  const active = enabled ? activeBlock(blocks, now) : null;
  const next = enabled ? nextBlock(blocks, now) : null;
  const paused = enabled && !!school?.school.pausedUntil && school.school.pausedUntil > now.getTime();
  const progress = active ? Math.min(1, (now.getTime() - active.start) / (active.end - active.start)) : null;

  let word = 'Frei.';
  let note = next
    ? `Nächster Unterricht ${formatWhen(next.start, now)} Uhr. Dann sind alle Apps gesperrt.`
    : 'In den nächsten zwei Wochen ist kein Unterricht eingetragen.';
  if (!enabled) {
    word = 'Aus.';
    note = 'Der Schul-Modus ist ausgeschaltet. Ein Elternteil kann ihn im Eltern-Bereich einschalten.';
  } else if (active) {
    word = 'Unterricht.';
    note = `Bis ${formatClock(active.end)} Uhr sind alle Apps gesperrt. Telefon und Notruf gehen immer.`;
  } else if (paused) {
    word = 'Ausgesetzt.';
    note = 'Ein Elternteil hat den Schul-Modus für heute ausgesetzt. Ab morgen gilt er wieder.';
  }

  return (
    <Screen eyebrow={runtime.demo ? 'Vorschau · es wird nichts gesperrt' : formatTodayDe(now)} title="Schule">
      {missingPermission && (
        <WarningBox title="Berechtigung fehlt">
          Ohne Berechtigung kann Keine Zeit im Unterricht nichts sperren. Bitte erlaube den Zugriff wieder in den
          Systemeinstellungen.
        </WarningBox>
      )}
      {tamper.map((t) => (
        <WarningBox key={t.kind} title={t.kind === 'clock' ? 'Uhrzeit verstellt' : 'Schutz ausgeschaltet'}>
          {t.text}
        </WarningBox>
      ))}
      {school?.cache?.error && school.school.source === 'webuntis' && (
        <WarningBox title="Stundenplan nicht aktuell">
          {school.cache.error} Bis es wieder klappt, gelten die zuletzt geladenen Zeiten.
        </WarningBox>
      )}

      <View style={local.hero}>
        <Text style={local.heroLabel}>Jetzt</Text>
        <View style={local.heroValueBox}>
          <Text style={local.heroWord}>{word}</Text>
        </View>
        <View style={local.heroBar}>
          {progress != null && <View style={[local.heroFill, { width: `${Math.round(progress * 100)}%` }]} />}
        </View>
        <Text style={local.heroNote}>{note}</Text>
      </View>

      {enabled && <UpcomingCard blocks={blocks} now={now} source={school?.school.source ?? 'fixed'} />}

      <Card>
        <Text style={local.cardTitle}>Telefon und Notruf</Text>
        <Text style={[styles.muted, local.status]}>
          Anrufen und der Notruf gehen immer, auch während des Unterrichts.
        </Text>
      </Card>

      <Card>
        <Text style={local.cardTitle}>Für Eltern</Text>
        <Text style={[styles.muted, local.status]}>
          Mit dem Eltern-Code: Unterrichtszeiten ändern, den Schul-Modus heute aussetzen (z. B. bei Krankheit oder
          einem Ausflug) oder ganz ausschalten.
        </Text>
        <Button label="Eltern-Bereich öffnen" variant="secondary" onPress={() => setView('code')} />
      </Card>

      {onResetDemo && <Button label="Vorschau zurücksetzen" variant="ghost" onPress={onResetDemo} />}
    </Screen>
  );
}

function UpcomingCard({ blocks, now, source }: { blocks: SchoolBlock[]; now: Date; source: 'webuntis' | 'fixed' }) {
  const upcoming = blocks.filter((b) => b.end > now.getTime()).slice(0, 5);
  return (
    <Card>
      <View style={local.cardHead}>
        <Text style={local.cardTitle}>Gesperrt</Text>
        <Text style={local.cardMeta}>{source === 'webuntis' ? 'aus WebUntis' : 'feste Zeiten'}</Text>
      </View>
      {upcoming.length === 0 ? (
        <Text style={[styles.muted, local.status]}>Keine Unterrichtszeiten in den nächsten zwei Wochen.</Text>
      ) : (
        <View style={local.list}>
          {upcoming.map((b, i) => (
            <View key={b.start} style={[local.row, i === upcoming.length - 1 && { borderBottomWidth: 0 }]}>
              <Text style={local.rowLabel}>{formatWhen(b.start, now)}</Text>
              <Text style={local.rowValue}>bis {formatClock(b.end)}</Text>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

const local = StyleSheet.create({
  hero: { backgroundColor: colors.primary, borderRadius: 32, paddingHorizontal: 24, paddingVertical: 34, marginBottom: 16 },
  heroLabel: { fontFamily: fonts.semibold, fontSize: 15, color: colors.amber, textAlign: 'center' },
  heroValueBox: { marginTop: 6, minHeight: 84, justifyContent: 'center', alignItems: 'center' },
  heroWord: {
    fontFamily: fonts.display,
    color: colors.onPrimary,
    fontSize: 46,
    lineHeight: 54,
    letterSpacing: -2,
    textAlign: 'center',
  },
  heroBar: { height: 6, borderRadius: 3, backgroundColor: 'rgba(248,242,239,0.14)', marginTop: 22, overflow: 'hidden' },
  heroFill: { height: 6, borderRadius: 3, backgroundColor: colors.amber },
  heroNote: { fontFamily: fonts.body, color: colors.onPrimaryMuted, fontSize: 14, lineHeight: 21, marginTop: 18, textAlign: 'center' },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
  cardTitle: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, letterSpacing: -0.8, color: colors.text, marginBottom: 2 },
  cardMeta: { fontFamily: fonts.semibold, fontSize: 13, color: colors.beigeDeep },
  status: { marginTop: 10, marginBottom: 16 },
  list: { marginTop: 6 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  rowLabel: { fontFamily: fonts.semibold, color: colors.text, fontSize: 16 },
  rowValue: { fontFamily: fonts.semibold, color: colors.muted, fontSize: 14 },
});
