import React, { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import {
  bonusMinutesThisWeek,
  bonusMinutesToday,
  carryMinutes,
  creditMinutes,
  CreditState,
  formatDayDe,
  formatLastLockedDayDe,
  formatMinutesDe,
  isLocked,
  normalizeTickets,
  redeemTicket,
  Settings,
  ticketConfig,
  TicketState,
  ticketsLeft,
} from '../logic/rules';
import type { AppLimit, TamperWarning } from '../platform/types';
import { DEMO_CODE } from '../platform/demo';
import type { AppUsage } from '../platform/types';
import { CodeLock } from '../pin';
import type { Runtime } from '../platform/runtime';
import { storage } from '../storage';
import { BigTime, Button, Card, colors, fonts, Screen, styles, TicketIcons, WarningBox } from '../ui';
import { Dialog } from '../dialog';
import { makePlan } from './plan';
import { effectiveAppLimits } from '../logic/parentOptions';
import { ParentOptions } from './ParentOptions';
import { syncRemote } from './remoteSync';
import { updatePeriod } from './rollover';
import { clockWarnings, isClockSuspicious } from './clock';
import { SchoolStatus, syncSchool } from './schoolSync';
import { activeBlock, formatClock, formatWhen } from '../logic/school';

const REFRESH_MS = 30_000;

export function Dashboard({
  runtime,
  settings,
  onChangeSettings,
  onEmergency,
  onResetDemo,
}: {
  runtime: Runtime;
  settings: Settings;
  onChangeSettings: () => void;
  onEmergency: () => void;
  onResetDemo?: () => void;
}) {
  const [now, setNow] = useState(() => new Date());
  const [tickets, setTickets] = useState<TicketState>(() => normalizeTickets(null, new Date()));
  const [credits, setCredits] = useState<CreditState | null>(null);
  const [usedMinutes, setUsedMinutes] = useState<number | null>(null);
  const [limitReached, setLimitReached] = useState(false);
  const [missingPermission, setMissingPermission] = useState(false);
  const [tamper, setTamper] = useState<TamperWarning[]>([]);
  const [school, setSchool] = useState<SchoolStatus | null>(null);
  const [redeeming, setRedeeming] = useState(false);
  const [view, setView] = useState<'main' | 'codeSettings' | 'codeParent' | 'parent'>('main');
  const [usage, setUsage] = useState<AppUsage[] | null>(null);
  const [appLimits, setAppLimits] = useState<AppLimit[]>([]);
  const [remoteInfo, setRemoteInfo] = useState<{ pending: boolean; waiting: number }>({ pending: false, waiting: 0 });

  const { adapter } = runtime;
  const weekly = settings.mode === 'weekly';

  const refresh = useCallback(async () => {
    const current = new Date();
    setNow(current);
    try {
      // Neuer Tag / neue Woche: evtl. gesparte Zeit gutschreiben (nicht bei verstellter Uhr)
      if (!(await isClockSuspicious(adapter, current))) await updatePeriod(adapter, settings, current);
    } catch {
      // nächster Versuch beim nächsten Aktualisieren
    }
    try {
      // Schul-Modus: Stundenplan aktualisieren und Unterrichtszeiten ans Handy geben
      setSchool(await syncSchool(adapter, current, { demo: runtime.demo }));
    } catch {
      // beim nächsten Aktualisieren erneut
    }
    const options = await storage.loadParentOptions();
    setAppLimits(effectiveAppLimits(options, current));
    const t = normalizeTickets(await storage.loadTickets(), current);
    const c = await storage.loadCredits();
    setTickets(t);
    setCredits(c);
    const plan = makePlan(settings, t, c, current);
    try {
      const [used, reached, perms] = await Promise.all([
        adapter.getUsedMinutes(plan),
        adapter.isLimitReached(plan),
        adapter.getPermissionSteps(),
      ]);
      setUsedMinutes(used);
      setLimitReached(reached);
      setMissingPermission(perms.some((p) => !p.granted));
      setTamper(await clockWarnings(adapter, current));
      setUsage(await loadUsage(adapter, plan, options.appLimits));
    } catch {
      // Anzeige bleibt beim letzten Stand
    }
  }, [adapter, settings, runtime.demo]);

  // Beim Öffnen: sicherstellen, dass die Überwachung läuft (hebt keine Sperre auf)
  useEffect(() => {
    (async () => {
      const current = new Date();
      const t = normalizeTickets(await storage.loadTickets(), current);
      const c = await storage.loadCredits();
      try {
        await adapter.ensureRunning(makePlan(settings, t, c, current));
      } catch {
        // wird in refresh() als fehlende Berechtigung angezeigt
      }
      refresh();
    })();
    // Nur einmal beim Öffnen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    const timer = setInterval(refresh, REFRESH_MS);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [refresh]);

  // Antworten der Eltern auf eine E-Mail-Anfrage abholen
  const syncParents = useCallback(async () => {
    try {
      const r = await syncRemote(runtime, settings);
      if (!r) return;
      setRemoteInfo({ pending: !!r.pending, waiting: r.waiting });
      if (r.applied > 0) {
        Dialog.alert('Zeit ist da', `Deine Eltern haben dir ${formatMinutesDe(r.applied)} geschenkt.`);
        refresh();
      } else if (r.denied > 0) {
        Dialog.alert('Leider nein', 'Deine Eltern haben deine Anfrage abgelehnt. Deine Tickets kannst du trotzdem einlösen.');
      }
    } catch {
      // ohne Internet: beim nächsten Mal
    }
  }, [runtime, settings, refresh]);

  useEffect(() => {
    syncParents();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && syncParents());
    const timer = setInterval(syncParents, REFRESH_MS);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [syncParents]);

  const plan = makePlan(settings, tickets, credits, now);
  const allowed = plan.limitMinutes + plan.bonusMinutes;
  const fromParents = creditMinutes(settings.mode, credits, now);
  const carry = carryMinutes(settings.mode, credits, now);
  const fromTickets = weekly ? bonusMinutesThisWeek(tickets, now) : bonusMinutesToday(tickets, now);
  const tcfg = ticketConfig(settings);
  const left = ticketsLeft(tickets, now, tcfg.perWeek);
  const locked = isLocked(settings, now);
  const lockedUntil = new Date(settings.lockedUntil);

  const doRedeem = async () => {
    setRedeeming(true);
    try {
      const current = new Date();
      const lesson = school ? activeBlock(school.blocks, current) : null;
      if (lesson) {
        Dialog.alert(
          'Gerade ist Unterricht',
          `Während des Unterrichts gibt es keine Tickets. Ab ${formatClock(lesson.end)} Uhr geht es wieder.`,
        );
        return;
      }
      if (await isClockSuspicious(adapter, current)) {
        Dialog.alert(
          'Uhrzeit stimmt nicht',
          'Die Uhrzeit auf dem Handy wurde verstellt. Stelle unter Einstellungen die automatische Uhrzeit wieder ein, dann kannst du Tickets einlösen.',
        );
        return;
      }
      const t = normalizeTickets(await storage.loadTickets(), current);
      const c = await storage.loadCredits();
      // Erneut prüfen, damit niemand ein Ticket verschwendet
      const reached = await adapter.isLimitReached(makePlan(settings, t, c, current));
      const result = redeemTicket(t, current, reached, tcfg);
      if (!result.ok) {
        Dialog.alert(
          'Ticket nicht eingelöst',
          result.reason === 'none-left'
            ? 'Du hast diese Woche keine Tickets mehr. Am Montag gibt es neue.'
            : 'Deine Zeit ist noch nicht aufgebraucht. Tickets kannst du erst einlösen, wenn die Apps gesperrt sind.',
        );
        return;
      }
      await adapter.grantBonus(makePlan(settings, result.state, c, current), tcfg.minutes);
      await storage.saveTickets(result.state);
      setTickets(result.state);
      Dialog.alert('Ticket eingelöst', `Du hast jetzt ${tcfg.minutes} Minuten extra.`);
    } catch (e: any) {
      Dialog.alert('Das hat nicht geklappt', String(e?.message ?? e));
    } finally {
      setRedeeming(false);
      refresh();
    }
  };

  const confirmRedeem = () =>
    Dialog.alert(
      'Ticket einlösen?',
      `Du bekommst ${tcfg.minutes} Minuten extra. Danach hast du diese Woche noch ${left - 1} ${left - 1 === 1 ? 'Ticket' : 'Tickets'}.`,
      [
        { text: 'Abbrechen', style: 'cancel' },
        { text: 'Einlösen', onPress: doRedeem },
      ],
    );

  // Nach Ablauf der Sperre dürfen nur die Eltern (mit Bildschirmcode) die Einstellungen ändern.
  const progress = usedMinutes != null ? Math.min(1, usedMinutes / allowed) : limitReached ? 1 : null;
  const remaining = usedMinutes != null ? Math.max(0, allowed - usedMinutes) : null;

  // Zeit-Konto: Zusatzminuten (Tickets, Eltern, gespart). Sie laufen erst, wenn die eigene Zeit verbraucht ist,
  // und nur, solange eine begrenzte App offen ist.
  const konto = remaining != null ? Math.min(plan.bonusMinutes, remaining) : plan.bonusMinutes;

  if (view === 'codeSettings' || view === 'codeParent') {
    const forSettings = view === 'codeSettings';
    return (
      <CodeLock
        title={forSettings ? 'Einstellungen ändern' : 'Eltern-Bereich'}
        subtitle={
          forSettings
            ? 'Nur ein Elternteil kann die Einstellungen ändern.'
            : 'Zeit für einzelne Apps und Zeit sparen, nur mit dem Bildschirmcode.'
        }
        demoCode={runtime.demo ? DEMO_CODE : undefined}
        onVerified={() => {
          if (forSettings) {
            setView('main');
            onChangeSettings();
          } else setView('parent');
        }}
        onCancel={() => setView('main')}
      />
    );
  }

  if (view === 'parent') {
    return (
      <ParentOptions
        runtime={runtime}
        settings={settings}
        onClose={() => {
          setView('main');
          refresh();
        }}
      />
    );
  }

  const limitFor = (id: string) => appLimits.find((l) => l.id === id);
  const maxUsage = Math.max(1, ...(usage ?? []).map((u) => u.minutes));

  return (
    <Screen
      eyebrow={runtime.demo ? 'Vorschau · es wird nichts gesperrt' : formatTodayDe(now)}
      title={weekly ? 'Diese Woche' : 'Heute'}
    >
      {missingPermission && (
        <WarningBox title="Berechtigung fehlt">
          Ohne Berechtigung kann Keine Zeit deine Apps nicht sperren. Bitte erlaube den Zugriff wieder in den
          Systemeinstellungen.
        </WarningBox>
      )}
      {tamper.map((t) => (
        <WarningBox key={t.kind} title={t.kind === 'clock' ? 'Uhrzeit verstellt' : 'Schutz ausgeschaltet'}>
          {t.text}
        </WarningBox>
      ))}

      <View style={local.hero}>
        <Text style={local.heroLabel}>
          {limitReached ? 'Deine Zeit' : weekly ? 'Noch übrig diese Woche' : 'Noch übrig heute'}
        </Text>
        <View style={local.heroValueBox}>
          {limitReached ? (
            <Text style={local.heroWord}>Aufgebraucht.</Text>
          ) : remaining != null ? (
            <BigTime minutes={remaining} size={76} color={colors.onPrimary} unitColor={colors.amber} align="center" />
          ) : (
            <Text style={local.heroWord}>Läuft.</Text>
          )}
        </View>
        <View style={local.heroBar}>
          {progress != null && <View style={[local.heroFill, { width: `${Math.round(progress * 100)}%` }]} />}
        </View>
        <View style={local.stats}>
          <Stat label="Verbraucht" value={usedMinutes != null ? formatMinutesDe(usedMinutes) : '–'} />
          <View style={local.statDivider} />
          <Stat label="Zeit-Konto" value={formatMinutesDe(konto)} accent={konto > 0} />
          <View style={local.statDivider} />
          <Stat label="Gesamt" value={formatMinutesDe(allowed)} />
        </View>
        <Text style={local.heroNote}>
          {limitReached
            ? weekly
              ? 'Deine Apps sind bis Montag gesperrt.'
              : 'Deine Apps sind bis morgen gesperrt.'
            : 'Ist die Zeit aufgebraucht, werden deine Apps automatisch gesperrt.'}
        </Text>
      </View>

      {school?.school.enabled && <SchoolCard blocks={school.blocks} now={now} />}

      <Card>
        <View style={local.cardHead}>
          <Text style={local.cardTitle}>Tickets</Text>
          <Text style={local.cardMeta}>
            {left} von {tcfg.perWeek} übrig
          </Text>
        </View>
        <TicketIcons left={left} total={tcfg.perWeek} minutes={tcfg.minutes} />
        <Text style={[styles.muted, local.status]}>
          {left > 0
            ? `Jedes Ticket bringt ${tcfg.minutes} Minuten extra, sobald deine Zeit aufgebraucht ist.`
            : 'Am Montag gibt es neue Tickets.'}
        </Text>
        <Button
          label={`Ticket einlösen (+${tcfg.minutes} Min.)`}
          onPress={confirmRedeem}
          disabled={left < 1 || !limitReached}
          loading={redeeming}
        />
      </Card>

      <Card>
        <View style={local.cardHead}>
          <Text style={local.cardTitle}>Zeit-Konto</Text>
          <Text style={local.cardMeta}>{formatMinutesDe(konto)} übrig</Text>
        </View>
        {[
          ['Aus Tickets', fromTickets],
          ['Von deinen Eltern', fromParents],
          [weekly ? 'Gespart aus der letzten Woche' : 'Gespart von gestern', carry],
        ]
          .filter(([, m]) => (m as number) > 0)
          .map(([k, m]) => (
            <View key={k as string} style={local.row}>
              <Text style={styles.muted}>{k}</Text>
              <Text style={local.rowValue}>+{formatMinutesDe(m as number)}</Text>
            </View>
          ))}
        <Text style={[styles.muted, local.status]}>
          {plan.bonusMinutes > 0
            ? 'Die Zeit auf deinem Konto läuft nur, solange eine begrenzte App offen ist. Schließt du die App, wird sie angehalten.'
            : 'Noch leer. Löst du ein Ticket ein, landen die Minuten hier. Sie laufen erst, wenn du eine begrenzte App öffnest, und halten an, sobald du sie schließt.'}
        </Text>
      </Card>

      <Card>
        <View style={local.cardHead}>
          <Text style={local.cardTitle}>Zeit pro App</Text>
          {usage != null && <Text style={local.cardMeta}>{weekly ? 'diese Woche' : 'heute'}</Text>}
        </View>
        {usage == null ? (
          <Text style={[styles.muted, local.status]}>
            Auf dem iPhone zeigt Apple die Minuten pro App nur in den Einstellungen unter Bildschirmzeit. Keine Zeit
            sperrt trotzdem pünktlich.
          </Text>
        ) : usage.length === 0 ? (
          <Text style={[styles.muted, local.status]}>Noch keine Nutzung {weekly ? 'diese Woche' : 'heute'}.</Text>
        ) : (
          <View style={local.usageList}>
            {usage.map((u) => {
              const cap = limitFor(u.id);
              return (
                <View key={u.id} style={local.usageItem} accessibilityLabel={`${u.label}: ${formatMinutesDe(u.minutes)}`}>
                  <View style={local.usageHead}>
                    <Text style={local.usageLabel} numberOfLines={1}>
                      {u.label}
                    </Text>
                    <Text style={local.usageValue}>{formatMinutesDe(u.minutes)}</Text>
                  </View>
                  <View style={local.usageBar}>
                    <View style={[local.usageFill, { width: `${Math.round((u.minutes / maxUsage) * 100)}%` }]} />
                  </View>
                  {cap != null && (
                    <Text style={local.usageCap}>
                      Eigene Zeit: {formatMinutesDe(cap.minutes)} pro Tag
                      {cap.extraToday ? `, heute +${formatMinutesDe(cap.extraToday)}` : ''}
                    </Text>
                  )}
                </View>
              );
            })}
          </View>
        )}
        {adapter.supportsAppDetails && (
          <Button label="Zeit für einzelne Apps festlegen" variant="secondary" onPress={() => setView('codeParent')} />
        )}
      </Card>

      <Card>
        <Text style={local.cardTitle}>Notfall</Text>
        <Text style={[styles.muted, local.status]}>
          {remoteInfo.pending
            ? 'Deine Anfrage ist bei deinen Eltern. Sobald sie antworten, kommt die Zeit von selbst.'
            : remoteInfo.waiting > 0
              ? `${formatMinutesDe(remoteInfo.waiting)} von deinen Eltern warten auf dich. Sie werden frei, sobald deine Zeit aufgebraucht ist.`
              : 'Frag deine Eltern per E-Mail um mehr Zeit, oder ein Elternteil gibt sie dir direkt mit dem Bildschirmcode.'}
        </Text>
        <Button label="Notfallknopf" variant="danger" onPress={onEmergency} />
      </Card>

      <Card>
        <Text style={local.cardTitle}>Einstellungen</Text>
        {[
          ['Apps', settings.selection.summary],
          ...(settings.exceptions ? [['Ohne Limit', settings.exceptions.summary]] : []),
          [weekly ? 'Wochenguthaben' : 'Tageslimit', formatMinutesDe(settings.limitMinutes)],
        ].map(([k, v]) => (
          <View key={k} style={local.row}>
            <Text style={styles.muted}>{k}</Text>
            <Text style={local.rowValue} numberOfLines={1}>
              {v}
            </Text>
          </View>
        ))}
        {locked ? (
          <Text style={[styles.muted, local.status]}>
            Festgelegt bis einschließlich {formatLastLockedDayDe(lockedUntil)}. Ab {formatDayDe(lockedUntil)} können
            deine Eltern sie ändern.
          </Text>
        ) : (
          <>
            <Text style={[styles.muted, local.status]}>Die Einstellungen können jetzt geändert werden.</Text>
            <Button label="Einstellungen ändern" variant="secondary" onPress={() => setView('codeSettings')} />
          </>
        )}
      </Card>

      <Card>
        <Text style={local.cardTitle}>Für Eltern</Text>
        <Text style={[styles.muted, local.status]}>
          Mit dem Bildschirmcode jederzeit: den Schul-Modus einrichten, eine eigene Zeit für einzelne Apps festlegen
          und ungenutzte Zeit {weekly ? 'auf die nächste Woche' : 'auf den nächsten Tag'} übertragen.
        </Text>
        <Button label="Eltern-Bereich öffnen" variant="secondary" onPress={() => setView('codeParent')} />
      </Card>

      {onResetDemo && <Button label="Vorschau zurücksetzen" variant="ghost" onPress={onResetDemo} />}
    </Screen>
  );
}

/** Schul-Modus auf der Übersicht: läuft gerade Unterricht, oder wann ist der nächste? */
function SchoolCard({ blocks, now }: { blocks: { start: number; end: number }[]; now: Date }) {
  const active = activeBlock(blocks, now);
  const next = blocks.find((b) => b.start > now.getTime());
  return (
    <Card style={active ? local.schoolActive : undefined}>
      <View style={local.cardHead}>
        <Text style={[local.cardTitle, active && { color: colors.onPrimary }]}>Schule</Text>
        <Text style={[local.cardMeta, active && { color: colors.amber }]}>{active ? 'Unterricht' : 'Schul-Modus an'}</Text>
      </View>
      <Text style={[styles.muted, local.status, active && { color: colors.onPrimaryMuted }]}>
        {active
          ? `Bis ${formatClock(active.end)} Uhr sind alle Apps gesperrt. Telefon und Notruf gehen immer.`
          : next
            ? `Nächster Unterricht ${formatWhen(next.start, now)} bis ${formatClock(next.end)} Uhr. Dann sind alle Apps gesperrt, Telefon und Notruf gehen immer.`
            : 'Keine Unterrichtszeiten in den nächsten zwei Wochen.'}
      </Text>
    </Card>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <View style={local.stat}>
      <Text style={local.statLabel}>{label}</Text>
      <Text style={[local.statValue, accent && { color: colors.amber }]}>{value}</Text>
    </View>
  );
}

/** Minuten pro App: begrenzte Apps und Apps mit eigenem Limit zusammen, größte zuerst */
async function loadUsage(adapter: Runtime['adapter'], plan: ReturnType<typeof makePlan>, limits: AppLimit[]) {
  if (!adapter.supportsAppDetails) return null;
  const main = await adapter.getUsageByApp(plan);
  if (main == null) return null;
  const known = new Set(main.map((u) => u.id));
  const extra = limits.filter((l) => !known.has(l.id));
  if (extra.length === 0) return main;
  const more =
    (await adapter.getUsageByApp({
      ...plan,
      selection: { count: extra.length, summary: '', packages: extra.map((l) => l.id), labels: extra.map((l) => l.label) },
      exceptions: null,
    })) ?? [];
  return [...main, ...more].sort((a, b) => b.minutes - a.minutes);
}

/** z. B. "Samstag, 12. Dezember" */
function formatTodayDe(d: Date): string {
  return d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
}

const local = StyleSheet.create({
  schoolActive: { backgroundColor: colors.primary },
  stats: {
    flexDirection: 'row',
    marginTop: 24,
  },
  stat: { flex: 1 },
  statDivider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.onPrimaryLine, marginHorizontal: 10 },
  statLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.onPrimaryMuted, textAlign: 'center' },
  statValue: { fontFamily: fonts.bold, color: colors.onPrimary, fontSize: 15, lineHeight: 20, marginTop: 4, textAlign: 'center' },
  usageList: { marginTop: 14, marginBottom: 18, gap: 18 },
  usageItem: {},
  usageHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
  usageLabel: { fontFamily: fonts.semibold, color: colors.text, fontSize: 15, flexShrink: 1 },
  usageValue: { fontFamily: fonts.bold, color: colors.primary, fontSize: 15 },
  usageBar: { height: 6, borderRadius: 3, backgroundColor: colors.tint, marginTop: 8, overflow: 'hidden' },
  usageFill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
  usageCap: { fontFamily: fonts.medium, fontSize: 12, color: colors.beigeDeep, marginTop: 6 },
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
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  rowValue: { fontFamily: fonts.semibold, color: colors.text, fontSize: 14, flexShrink: 1, textAlign: 'right' },
});
