import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Dialog } from '../dialog';
import {
  DEFAULT_SCHOOL,
  endOfDay,
  formatClock,
  formatWhen,
  isValidIcalUrl,
  minutesToClock,
  SchoolBlock,
  SchoolSettings,
} from '../logic/school';
import type { Runtime } from '../platform/runtime';
import { SchoolPlanCache, storage } from '../storage';
import { Button, Card, CheckDot, Chips, colors, Field, fonts, Screen, styles } from '../ui';
import { DEMO_ICAL_URL, syncSchool } from './schoolSync';

const START_OPTIONS = [7 * 60 + 30, 7 * 60 + 45, 7 * 60 + 55, 8 * 60, 8 * 60 + 15];
const END_OPTIONS = [12 * 60, 12 * 60 + 30, 13 * 60, 13 * 60 + 15, 14 * 60, 15 * 60, 15 * 60 + 30, 16 * 60];
const DAY_NAMES = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

/**
 * Unterrichtszeiten festlegen. Zwei Einsatzorte:
 * - "setup": Schritt der Einrichtung (Schul-Modus ist dann immer an)
 * - "parent": Eltern-Bereich (nur mit Code): ändern, ein- und ausschalten, heute aussetzen
 * Während des Unterrichts sind alle Apps gesperrt. Telefon und Notruf bleiben immer frei.
 */
export function SchoolMode({
  runtime,
  onClose,
  variant = 'parent',
  step,
  totalSteps,
  onBack,
}: {
  runtime: Runtime;
  onClose: () => void;
  variant?: 'setup' | 'parent';
  step?: number;
  totalSteps?: number;
  onBack?: () => void;
}) {
  const setup = variant === 'setup';
  const { adapter } = runtime;
  const [school, setSchool] = useState<SchoolSettings>(DEFAULT_SCHOOL);
  const [url, setUrl] = useState('');
  const [blocks, setBlocks] = useState<SchoolBlock[]>([]);
  const [cache, setCache] = useState<SchoolPlanCache | null>(null);
  const [busy, setBusy] = useState(false);
  const now = new Date();

  useEffect(() => {
    (async () => {
      const loaded = await storage.loadSchool();
      // Bei der Einrichtung ist der Schul-Modus immer an
      const s = setup && !loaded.enabled ? { ...loaded, enabled: true } : loaded;
      if (s !== loaded) await storage.saveSchool(s);
      setSchool(s);
      setUrl(s.icalUrl);
      const r = await syncSchool(adapter, new Date(), { demo: runtime.demo });
      setBlocks(r.blocks);
      setCache(r.cache);
    })();
  }, [adapter, runtime.demo, setup]);

  /** Speichern und sofort ans Handy geben */
  const apply = async (next: SchoolSettings, force = false) => {
    setBusy(true);
    try {
      await storage.saveSchool(next);
      setSchool(next);
      const r = await syncSchool(adapter, new Date(), { demo: runtime.demo, force });
      setBlocks(r.blocks);
      setCache(r.cache);
      return r;
    } catch (e: any) {
      Dialog.alert('Das hat nicht geklappt', String(e?.message ?? e));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const loadPlan = async () => {
    if (!isValidIcalUrl(url)) {
      Dialog.alert('Link prüfen', 'Das sieht nicht wie ein Kalender-Link aus. Er beginnt mit https:// oder webcal://.');
      return;
    }
    const r = await apply({ ...school, enabled: true, source: 'webuntis', icalUrl: url.trim() }, true);
    if (r?.cache?.error) Dialog.alert('Stundenplan nicht geladen', r.cache.error);
  };

  const toggleDay = (d: number) => {
    const days = school.fixedDays.includes(d) ? school.fixedDays.filter((x) => x !== d) : [...school.fixedDays, d].sort();
    apply({ ...school, fixedDays: days });
  };

  const active = blocks.find((b) => b.start <= now.getTime() && now.getTime() < b.end);
  const paused = !!school.pausedUntil && school.pausedUntil > now.getTime();

  return (
    <Screen
      eyebrow={setup ? undefined : 'Eltern-Bereich'}
      step={step}
      totalSteps={totalSteps}
      title={setup ? 'Wann ist Unterricht?' : 'Schul-Modus'}
      subtitle={
        setup
          ? 'Während dieser Zeiten sind alle Apps gesperrt. Telefon und Notruf gehen immer. Freistunden und ausgefallene Stunden sind frei.'
          : 'Während des Unterrichts sind alle Apps gesperrt. Telefon und Notruf gehen immer. Freistunden und ausgefallene Stunden sind frei.'
      }
      footer={
        setup ? (
          <>
            <Button label="Weiter" onPress={onClose} disabled={blocks.length === 0 || busy} />
            {onBack && <Button label="Zurück" variant="ghost" onPress={onBack} />}
          </>
        ) : (
          <Button label="Fertig" onPress={onClose} />
        )
      }
    >
      {!setup && (
      <Card>
        <Pressable
          style={local.toggle}
          accessibilityRole="switch"
          accessibilityLabel="Schul-Modus einschalten"
          accessibilityState={{ checked: school.enabled, disabled: busy }}
          disabled={busy}
          onPress={() => apply({ ...school, enabled: !school.enabled })}
        >
          <CheckDot on={school.enabled} />
          <Text style={[styles.text, local.toggleText]}>Schul-Modus einschalten</Text>
        </Pressable>
        {school.enabled && (
          <Text style={[styles.muted, local.note]}>
            {active
              ? `Gerade ist Unterricht bis ${formatClock(active.end)}. Alle Apps sind gesperrt.`
              : blocks.length
                ? `Nächster Unterricht: ${formatWhen(blocks[0].start, now)} bis ${formatClock(blocks[0].end)}.`
                : 'Noch keine Unterrichtszeiten. Lade den Stundenplan oder lege feste Zeiten fest.'}
          </Text>
        )}
      </Card>
      )}

      {!setup && school.enabled && (
        <Card>
          <Text style={local.cardTitle}>Heute aussetzen</Text>
          <Text style={[styles.muted, local.note]}>
            {paused
              ? 'Der Schul-Modus ist für heute ausgesetzt. Ab morgen gilt er wieder.'
              : 'Zum Beispiel bei Krankheit oder einem Ausflug: Der Schul-Modus gilt heute nicht, ab morgen wieder.'}
          </Text>
          <Button
            label={paused ? 'Heute doch wieder sperren' : 'Für heute aussetzen'}
            variant="secondary"
            loading={busy}
            onPress={() => apply({ ...school, pausedUntil: paused ? null : endOfDay(new Date()) })}
          />
        </Card>
      )}

      {school.enabled && (
        <>
          <Card>
            <Text style={local.cardTitle}>Woher kommen die Zeiten?</Text>
            <Chips
              options={['webuntis', 'fixed'] as SchoolSettings['source'][]}
              value={school.source}
              onChange={(source) => apply({ ...school, source })}
              format={(s) => (s === 'webuntis' ? 'Stundenplan (WebUntis)' : 'Feste Schulzeiten')}
            />
          </Card>

          {school.source === 'webuntis' ? (
            <Card>
              <Text style={local.cardTitle}>Stundenplan aus WebUntis</Text>
              <Text style={[styles.muted, local.note]}>
                So findest du den Link: In WebUntis (Browser) oben rechts auf dein Profil, dann „Freigaben“ und bei
                „Kalender veröffentlichen“ den Link kopieren. Nicht jede Schule hat das freigeschaltet. Dann frag im
                Sekretariat nach oder nutze feste Schulzeiten.
              </Text>
              <Field
                label="Kalender-Link (iCal)"
                value={url}
                onChangeText={setUrl}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                placeholder="https://… oder webcal://…"
              />
              {runtime.demo && !url && (
                <Button label="Vorschau: Beispiel-Stundenplan" variant="ghost" onPress={() => setUrl(DEMO_ICAL_URL)} />
              )}
              <Button label="Stundenplan laden" onPress={loadPlan} loading={busy} disabled={!url.trim()} />
              {cache && cache.fetchedAt > 0 && (
                <Text style={[styles.muted, local.note]}>
                  Zuletzt geladen {formatWhen(cache.fetchedAt, now)}: {cache.lessons} Stunden
                  {cache.cancelled ? `, davon ${cache.cancelled} ausgefallen` : ''}. Wird alle 2 Stunden neu geladen,
                  wenn Keine Zeit geöffnet ist.
                </Text>
              )}
              {cache?.error && <Text style={local.error}>{cache.error}</Text>}
            </Card>
          ) : (
            <Card>
              <Text style={local.cardTitle}>Feste Schulzeiten</Text>
              <Text style={local.label}>Schultage</Text>
              <View style={local.days}>
                {DAY_NAMES.map((n, i) => {
                  const on = school.fixedDays.includes(i + 1);
                  return (
                    <Pressable
                      key={n}
                      onPress={() => toggleDay(i + 1)}
                      style={[local.day, on && local.dayOn]}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                    >
                      <Text style={[local.dayText, on && local.dayTextOn]}>{n}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={local.label}>Beginn</Text>
              <Chips options={START_OPTIONS} value={school.fixedStart} onChange={(m) => apply({ ...school, fixedStart: m })} format={minutesToClock} />
              <Text style={local.label}>Ende</Text>
              <Chips options={END_OPTIONS} value={school.fixedEnd} onChange={(m) => apply({ ...school, fixedEnd: m })} format={minutesToClock} />
            </Card>
          )}

          {blocks.length > 0 && (
            <Card>
              <Text style={local.cardTitle}>Nächste Sperrzeiten</Text>
              {blocks.slice(0, 6).map((b, i) => (
                <View key={b.start} style={[local.row, i > 0 && local.rowLine]}>
                  <Text style={local.rowLabel}>{formatWhen(b.start, now)}</Text>
                  <Text style={styles.muted}>bis {formatClock(b.end)}</Text>
                </View>
              ))}
              {school.source === 'webuntis' && (
                <Text style={[styles.muted, local.note]}>
                  Kurze Pausen bleiben gesperrt, Lücken ab {school.freeGapMinutes} Minuten (Freistunde, Mittagspause) sind frei.
                </Text>
              )}
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

const local = StyleSheet.create({
  cardTitle: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, letterSpacing: -0.7, color: colors.text, marginBottom: 10 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  toggleText: { flex: 1 },
  note: { marginTop: 8, marginBottom: 8 },
  error: { fontFamily: fonts.semibold, color: colors.danger, fontSize: 14, marginTop: 8 },
  label: { fontFamily: fonts.bold, fontSize: 15, color: colors.text, marginTop: 8, marginBottom: 10 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  day: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayOn: { backgroundColor: colors.primary },
  dayText: { fontFamily: fonts.semibold, color: colors.primary, fontSize: 15 },
  dayTextOn: { color: colors.onPrimary },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  rowLabel: { fontFamily: fonts.semibold, color: colors.text, fontSize: 16 },
});
