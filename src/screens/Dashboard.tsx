import React, { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import {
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
import { DEMO_CODE } from '../platform/demo';
import { CodeLock } from '../pin';
import type { Runtime } from '../platform/runtime';
import { storage } from '../storage';
import { Button, Card, colors, fonts, Screen, styles, TicketIcons, WarningBox } from '../ui';
import { Dialog } from '../dialog';
import { makePlan } from './plan';
import { syncRemote } from './remoteSync';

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
  const [redeeming, setRedeeming] = useState(false);
  const [askCode, setAskCode] = useState(false);
  const [remoteInfo, setRemoteInfo] = useState<{ pending: boolean; waiting: number }>({ pending: false, waiting: 0 });

  const { adapter } = runtime;
  const weekly = settings.mode === 'weekly';

  const refresh = useCallback(async () => {
    const current = new Date();
    setNow(current);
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
    } catch {
      // Anzeige bleibt beim letzten Stand
    }
  }, [adapter, settings]);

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
  const tcfg = ticketConfig(settings);
  const left = ticketsLeft(tickets, now, tcfg.perWeek);
  const locked = isLocked(settings, now);
  const lockedUntil = new Date(settings.lockedUntil);

  const doRedeem = async () => {
    setRedeeming(true);
    try {
      const current = new Date();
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

  if (askCode) {
    return (
      <CodeLock
        title="Einstellungen ändern"
        subtitle="Nur ein Elternteil kann die Einstellungen ändern."
        demoCode={runtime.demo ? DEMO_CODE : undefined}
        onVerified={() => {
          setAskCode(false);
          onChangeSettings();
        }}
        onCancel={() => setAskCode(false)}
      />
    );
  }

  return (
    <Screen
      eyebrow={runtime.demo ? 'Vorschau, es wird nichts gesperrt' : undefined}
      title={weekly ? 'Diese Woche' : 'Heute'}
    >
      {missingPermission && (
        <WarningBox title="Berechtigung fehlt">
          Ohne Berechtigung kann Keine Zeit deine Apps nicht sperren. Bitte erlaube den Zugriff wieder in den
          Systemeinstellungen.
        </WarningBox>
      )}

      <View style={local.hero}>
        <Text style={local.heroLabel}>
          {limitReached ? 'Deine Zeit' : weekly ? 'Noch übrig diese Woche' : 'Noch übrig heute'}
        </Text>
        <Text style={local.heroValue} numberOfLines={1} adjustsFontSizeToFit>
          {limitReached ? 'Aufgebraucht' : remaining != null ? formatMinutesDe(remaining) : 'Läuft'}
        </Text>
        <View style={local.heroBar}>
          {progress != null && <View style={[local.heroFill, { width: `${Math.round(progress * 100)}%` }]} />}
        </View>
        <View style={local.heroMeta}>
          <Text style={local.heroMetaText}>
            {usedMinutes != null ? `${formatMinutesDe(usedMinutes)} genutzt` : weekly ? 'Wochenguthaben' : 'Tageslimit'}
          </Text>
          <Text style={local.heroMetaText}>{formatMinutesDe(allowed)} gesamt</Text>
        </View>
        {fromParents > 0 && <Text style={local.heroNote}>Davon von deinen Eltern: {formatMinutesDe(fromParents)}</Text>}
        <Text style={local.heroNote}>
          {limitReached
            ? weekly
              ? 'Deine Apps sind bis Montag gesperrt.'
              : 'Deine Apps sind bis morgen gesperrt.'
            : 'Ist die Zeit aufgebraucht, werden deine Apps automatisch gesperrt.'}
        </Text>
      </View>

      <Card>
        <View style={local.cardHead}>
          <Text style={local.cardTitle}>Tickets</Text>
          <Text style={styles.muted}>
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
            <Button label="Einstellungen ändern" variant="secondary" onPress={() => setAskCode(true)} />
          </>
        )}
      </Card>

      {onResetDemo && <Button label="Vorschau zurücksetzen" variant="ghost" onPress={onResetDemo} />}
    </Screen>
  );
}

const local = StyleSheet.create({
  hero: { backgroundColor: colors.primary, borderRadius: 16, padding: 24, marginBottom: 12 },
  heroLabel: { fontFamily: fonts.medium, color: colors.beige, fontSize: 14 },
  heroValue: { fontFamily: fonts.display, color: colors.onPrimary, fontSize: 38, lineHeight: 46, marginTop: 6 },
  heroBar: { height: 4, borderRadius: 2, backgroundColor: 'rgba(239,230,210,0.18)', marginTop: 18, overflow: 'hidden' },
  heroFill: { height: 4, backgroundColor: colors.beige },
  heroMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  heroMetaText: { fontFamily: fonts.body, color: colors.onPrimaryMuted, fontSize: 13 },
  heroNote: { fontFamily: fonts.body, color: colors.onPrimaryMuted, fontSize: 14, lineHeight: 21, marginTop: 12 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  cardTitle: { fontFamily: fonts.display, fontSize: 22, color: colors.text, marginBottom: 4 },
  status: { marginTop: 10, marginBottom: 14 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  rowValue: { fontFamily: fonts.medium, color: colors.text, fontSize: 14, flexShrink: 1, textAlign: 'right' },
});
