import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { AppSelection } from '../logic/rules';
import { CheckDot, colors, fonts, styles } from '../ui';
import type { AppPickerProps } from './types';
import type { ScreenTimeAdapter } from './types';

/**
 * Vorschau-Modus für Expo Go / Web: zeigt den kompletten Ablauf,
 * sperrt aber nichts, weil dort keine Bildschirmzeit-Schnittstelle verfügbar ist.
 */
/** Vorgaben, damit man die Vorschau ohne Eingaben durchklicken kann */
export const DEMO_CODE = '123456';
export const DEMO_PARENT_EMAIL = 'mama@beispiel.de';
export const DEMO_CHILD_NAME = 'Lena';
export const DEMO_SELECTION: AppSelection = {
  count: 2,
  packages: ['Instagram', 'TikTok'],
  labels: ['Instagram', 'TikTok'],
  summary: 'Instagram, TikTok',
};

const SAMPLE_APPS = ['Instagram', 'TikTok', 'YouTube', 'Snapchat', 'WhatsApp', 'Netflix', 'Spiele', 'Browser'];

export const demoScreenTime: ScreenTimeAdapter = {
  isAvailable: () => true,
  unavailableReason: () => '',
  getPermissionSteps: async () => [
    {
      key: 'demo',
      title: 'Zugriff auf Bildschirmzeit (Vorschau)',
      description: 'In der echten App fragt hier das System nach der Erlaubnis. In der Vorschau ist sie automatisch erteilt.',
      granted: true,
    },
  ],
  requestPermission: async () => {},
  applyRules: async () => {},
  ensureRunning: async () => {},
  grantBonus: async () => {},
  // In der Vorschau ist die eigene Zeit schon verbraucht, damit man Tickets und Notfallknopf ausprobieren kann.
  // Zusatzzeit (Ticket, Eltern) liegt danach auf dem Zeit-Konto, bis eine App geöffnet wird.
  isLimitReached: async (plan) => plan.bonusMinutes <= 0,
  getUsedMinutes: async (plan) => plan.limitMinutes,
  supportsAppDetails: true,
  async getUsageByApp(plan) {
    // Beispiel: die Zeit verteilt sich auf die gewählten Apps
    const names = plan.selection.labels ?? plan.selection.packages ?? [];
    const exempt = new Set(plan.exceptions?.packages ?? []);
    const apps = (plan.selection.packages ?? []).map((id, i) => ({ id, label: names[i] ?? id })).filter((a) => !exempt.has(a.id));
    if (apps.length === 0) return [];
    // Apps, die nur ein eigenes Eltern-Limit haben: kleine Beispielwerte
    if (!plan.selection.summary) return apps.map((a, i) => ({ ...a, minutes: 12 + ((i * 7) % 20) }));
    const weights = [0.55, 0.3, 0.1, 0.05];
    let rest = plan.limitMinutes;
    return apps
      .map((a, i) => {
        const m = i === apps.length - 1 ? rest : Math.round(plan.limitMinutes * (weights[i] ?? 0.05));
        rest -= m;
        return { ...a, minutes: Math.max(0, m) };
      })
      .sort((a, b) => b.minutes - a.minutes);
  },
  getPreviousPeriodUsedMinutes: async () => null,
  setAppLimits: async () => {},
};

/** Beispiel-Nutzung für Apps, die nicht begrenzt sind (für Einzel-Limits in der Vorschau) */
export const DEMO_ALL_APPS = SAMPLE_APPS;

export function DemoAppPicker({ value, onChange }: AppPickerProps) {
  const selected = new Set(value?.packages ?? []);
  const toggle = (name: string) => {
    const next = new Set(selected);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    const list = SAMPLE_APPS.filter((a) => next.has(a));
    const selection: AppSelection = { count: list.length, packages: list, labels: list, summary: list.join(', ') };
    onChange(selection);
  };
  return (
    <View>
      <Text style={[styles.muted, local.hint]}>Vorschau: Beispiel-Apps statt deiner echten Apps</Text>
      <View style={local.list}>
        {SAMPLE_APPS.map((name, i) => {
          const on = selected.has(name);
          return (
            <Pressable
              key={name}
              onPress={() => toggle(name)}
              style={[local.row, i > 0 && local.rowLine]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
            >
              <View style={local.avatar}>
                <Text style={local.avatarText}>{name[0]}</Text>
              </View>
              <Text style={local.label}>{name}</Text>
              <CheckDot on={on} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  hint: { marginBottom: 12 },
  list: {
    backgroundColor: colors.card,
    borderRadius: 20,
    paddingHorizontal: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 14 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: fonts.displayItalic, fontSize: 22, lineHeight: 24, color: colors.primary },
  label: { flex: 1, fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
});
