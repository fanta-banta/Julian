import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Dialog } from '../dialog';
import {
  addAppExtra,
  APP_EXTRA_OPTIONS,
  APP_LIMIT_OPTIONS,
  appExtraToday,
  effectiveAppLimits,
  DEFAULT_PARENT_OPTIONS,
  ParentOptions as Options,
  removeAppLimit,
  upsertAppLimits,
} from '../logic/parentOptions';
import { AppSelection, formatMinutesDe, Settings } from '../logic/rules';
import type { Runtime } from '../platform/runtime';
import { storage } from '../storage';
import { Button, Card, CheckDot, Chips, colors, fonts, Screen, styles } from '../ui';
import { SchoolMode } from './SchoolMode';
import { DEFAULT_SCHOOL, SchoolSettings } from '../logic/school';

/**
 * Eltern-Bereich (nur mit Bildschirmcode erreichbar). Gilt sofort,
 * unabhängig von der Sperrfrist der Einstellungen.
 */
export function ParentOptions({ runtime, settings, onClose }: { runtime: Runtime; settings: Settings; onClose: () => void }) {
  const { adapter } = runtime;
  const [options, setOptions] = useState<Options>(DEFAULT_PARENT_OPTIONS);
  const [adding, setAdding] = useState(false);
  const [pick, setPick] = useState<AppSelection | null>(null);
  const [minutes, setMinutes] = useState(30);
  const [saving, setSaving] = useState(false);
  /** App, deren eigene Zeit gerade verlängert wird */
  const [extending, setExtending] = useState<string | null>(null);
  const [extra, setExtra] = useState(APP_EXTRA_OPTIONS[0]);
  const [schoolOpen, setSchoolOpen] = useState(false);
  const [school, setSchool] = useState<SchoolSettings>(DEFAULT_SCHOOL);
  const weekly = settings.mode === 'weekly';
  const name = settings.childName?.trim() || 'dein Kind';
  const supported = adapter.supportsAppDetails;

  useEffect(() => {
    storage.loadParentOptions().then(setOptions);
  }, []);
  useEffect(() => {
    if (!schoolOpen) storage.loadSchool().then(setSchool);
  }, [schoolOpen]);

  const save = async (next: Options) => {
    setSaving(true);
    try {
      await storage.saveParentOptions(next);
      await adapter.setAppLimits(effectiveAppLimits(next, new Date()));
      setOptions(next);
      return true;
    } catch (e: any) {
      Dialog.alert('Das hat nicht geklappt', String(e?.message ?? e));
      return false;
    } finally {
      setSaving(false);
    }
  };

  if (schoolOpen) return <SchoolMode runtime={runtime} onClose={() => setSchoolOpen(false)} />;

  if (adding) {
    const ids = pick?.packages ?? [];
    const labels = pick?.labels ?? ids;
    return (
      <Screen
        eyebrow="Eltern-Bereich"
        title="Zeit für einzelne Apps"
        subtitle="Wähle eine oder mehrere Apps. Das Limit gilt jeden Tag, zusätzlich zur gemeinsamen Zeit."
        scrollable={runtime.pickerScrollable}
        footer={
          <>
            <Text style={local.pickTitle}>Wie lange pro Tag?</Text>
            <Chips options={APP_LIMIT_OPTIONS} value={minutes} onChange={setMinutes} format={(m) => formatMinutesDe(m)} />
            <Button
              label={ids.length ? `Zeit speichern (${ids.length} ${ids.length === 1 ? 'App' : 'Apps'})` : 'Zeit speichern'}
              disabled={ids.length === 0}
              loading={saving}
              onPress={async () => {
                const apps = ids.map((id, i) => ({ id, label: labels[i] ?? id }));
                if (await save({ ...options, appLimits: upsertAppLimits(options.appLimits, apps, minutes) })) {
                  setAdding(false);
                  setPick(null);
                }
              }}
            />
            <Button label="Abbrechen" variant="ghost" onPress={() => setAdding(false)} />
          </>
        }
      >
        <runtime.Picker kind="limited" value={pick} onChange={setPick} />
      </Screen>
    );
  }

  return (
    <Screen
      eyebrow="Eltern-Bereich"
      title="Für Eltern"
      subtitle="Diese Optionen kannst du jederzeit mit deinem Bildschirmcode ändern, auch während der Sperrfrist."
      footer={<Button label="Fertig" onPress={onClose} />}
    >
      <Card>
        <Text style={local.cardTitle}>Schul-Modus</Text>
        <Text style={[styles.muted, local.note]}>
          {school.enabled
            ? school.source === 'webuntis'
              ? 'An. Die Zeiten kommen aus dem WebUntis-Stundenplan. Während des Unterrichts sind alle Apps gesperrt.'
              : 'An. Während der festen Schulzeiten sind alle Apps gesperrt.'
            : `Während des Unterrichts alle Apps sperren, nach Stundenplan aus WebUntis oder zu festen Zeiten. Telefon und Notruf gehen immer.`}
        </Text>
        <Button
          label={school.enabled ? 'Schul-Modus ändern' : 'Schul-Modus einrichten'}
          variant="secondary"
          onPress={() => setSchoolOpen(true)}
        />
      </Card>

      <Card>
        <Text style={local.cardTitle}>Zeit sparen</Text>
        <Pressable
          style={local.toggle}
          accessibilityRole="switch"
          accessibilityLabel="Ungenutzte Zeit übertragen"
          accessibilityState={{ checked: options.rollover, disabled: !supported || saving }}
          disabled={!supported || saving}
          onPress={() => save({ ...options, rollover: !options.rollover })}
        >
          <CheckDot on={options.rollover} />
          <Text style={[styles.text, local.toggleText]}>
            Ungenutzte Zeit {weekly ? 'auf die nächste Woche' : 'auf den nächsten Tag'} übertragen
          </Text>
        </Pressable>
        <Text style={[styles.muted, local.note]}>
          {supported
            ? `Nutzt ${name} ${weekly ? 'in einer Woche' : 'an einem Tag'} nicht die ganze Zeit, kommt der Rest ${weekly ? 'in der nächsten Woche' : 'am nächsten Tag'} auf das Zeit-Konto. Höchstens ein ganzes ${weekly ? 'Wochenguthaben' : 'Tageslimit'}, damit sich nichts unbegrenzt ansammelt.`
            : 'Auf dem iPhone gibt Apple die genutzten Minuten nicht an Apps weiter. Deshalb lässt sich die gesparte Zeit dort nicht berechnen.'}
        </Text>
      </Card>

      <Card>
        <Text style={local.cardTitle}>Zeit für einzelne Apps</Text>
        <Text style={[styles.muted, local.note]}>
          {supported
            ? 'Eine eigene Zeit pro Tag für bestimmte Apps, unabhängig von der gemeinsamen Zeit. Ist sie aufgebraucht, wird nur diese App gesperrt.'
            : 'Auf dem iPhone sind Einzel-Limits in dieser Version noch nicht möglich. Du kannst sie in den iPhone-Einstellungen unter Bildschirmzeit festlegen.'}
        </Text>
        {options.appLimits.length === 0 ? (
          supported && <Text style={[styles.muted, local.empty]}>Noch keine eigenen Zeiten.</Text>
        ) : (
          options.appLimits.map((l) => {
            const extraToday = appExtraToday(options, l.id, new Date());
            return (
              <View key={l.id} style={local.item}>
                <View style={local.row}>
                  <View style={local.rowMain}>
                    <Text style={local.rowLabel} numberOfLines={1}>
                      {l.label}
                    </Text>
                    <Text style={styles.muted}>
                      {formatMinutesDe(l.minutes)} pro Tag
                      {extraToday > 0 ? `, heute +${formatMinutesDe(extraToday)}` : ''}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Zeit für ${l.label} heute verlängern`}
                    onPress={() => setExtending(extending === l.id ? null : l.id)}
                    style={local.remove}
                  >
                    <Text style={local.extendText}>Verlängern</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Zeit für ${l.label} entfernen`}
                    onPress={() => save({ ...options, appLimits: removeAppLimit(options.appLimits, l.id) })}
                    style={local.remove}
                  >
                    <Text style={local.removeText}>Entfernen</Text>
                  </Pressable>
                </View>
                {extending === l.id && (
                  <View style={local.extend}>
                    <Text style={styles.muted}>Nur für heute. Morgen gilt wieder die normale Zeit.</Text>
                    <Chips options={APP_EXTRA_OPTIONS} value={extra} onChange={setExtra} format={(m) => `+${formatMinutesDe(m)}`} />
                    <Button
                      label={`${l.label} heute +${formatMinutesDe(extra)}`}
                      variant="secondary"
                      loading={saving}
                      onPress={async () => {
                        if (await save(addAppExtra(options, l.id, extra, new Date()))) setExtending(null);
                      }}
                    />
                  </View>
                )}
              </View>
            );
          })
        )}
        {supported && <Button label="Zeit für eine App festlegen" variant="secondary" onPress={() => setAdding(true)} />}
      </Card>
    </Screen>
  );
}

const local = StyleSheet.create({
  cardTitle: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, letterSpacing: -0.8, color: colors.text, marginBottom: 10 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  toggleText: { flex: 1 },
  note: { marginTop: 8, marginBottom: 12 },
  empty: { marginBottom: 14 },
  pickTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.text },
  item: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 10 },
  extend: { paddingBottom: 12, gap: 10 },
  extendText: { fontFamily: fonts.bold, color: colors.primary, fontSize: 14 },
  rowMain: { flex: 1 },
  rowLabel: { fontFamily: fonts.semibold, color: colors.text, fontSize: 16 },
  remove: { paddingVertical: 6, paddingHorizontal: 10 },
  removeText: { fontFamily: fonts.semibold, color: colors.danger, fontSize: 14 },
});
