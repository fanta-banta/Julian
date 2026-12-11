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
export const DEMO_SELECTION: AppSelection = { count: 2, packages: ['Instagram', 'TikTok'], summary: 'Instagram, TikTok' };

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
  // In der Vorschau gilt die Zeit als aufgebraucht, damit man Tickets und Notfallknopf ausprobieren kann.
  isLimitReached: async () => true,
  getUsedMinutes: async () => null,
};

export function DemoAppPicker({ value, onChange }: AppPickerProps) {
  const selected = new Set(value?.packages ?? []);
  const toggle = (name: string) => {
    const next = new Set(selected);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    const list = SAMPLE_APPS.filter((a) => next.has(a));
    const selection: AppSelection = { count: list.length, packages: list, summary: list.join(', ') };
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
  list: { backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 14 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.beige,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: fonts.display, fontSize: 18, color: colors.primary },
  label: { flex: 1, fontFamily: fonts.medium, fontSize: 16, color: colors.text },
});
