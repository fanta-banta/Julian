import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DeviceActivitySelectionViewPersisted } from 'react-native-device-activity';
import type { AppSelection } from '../logic/rules';
import { colors, styles } from '../ui';
import type { AppPickerProps } from './types';
import { IOS_EXCEPTIONS_ID, IOS_SELECTION_ID } from './screenTime.ios';

function describe(apps: number, categories: number, web: number): AppSelection {
  const parts: string[] = [];
  if (apps) parts.push(`${apps} ${apps === 1 ? 'App' : 'Apps'}`);
  if (categories) parts.push(`${categories} ${categories === 1 ? 'Kategorie' : 'Kategorien'}`);
  if (web) parts.push(`${web} ${web === 1 ? 'Webseite' : 'Webseiten'}`);
  return { count: apps + categories + web, summary: parts.join(', ') };
}

/**
 * iOS zeigt hier Apples eigene Auswahlliste mit allen installierten Apps.
 * Apple gibt die App-Namen nicht an uns heraus, daher speichern wir nur die Anzahl.
 */
export function AppPicker({ value, onChange, kind = 'limited' }: AppPickerProps) {
  return (
    <View style={local.wrap}>
      {/* Hinweis hinter der Apple-Liste, falls diese einmal nicht lädt */}
      <View style={local.fallback}>
        <Text style={styles.muted}>Apple-Auswahl wird geladen …</Text>
      </View>
      <DeviceActivitySelectionViewPersisted
        style={local.picker}
        familyActivitySelectionId={kind === 'exceptions' ? IOS_EXCEPTIONS_ID : IOS_SELECTION_ID}
        headerText={
          kind === 'exceptions'
            ? 'Wähle die Apps, die nie gesperrt werden sollen'
            : 'Wähle die Apps oder ganze Kategorien, die du begrenzen möchtest'
        }
        includeEntireCategory
        onSelectionChange={(e) => {
          const m = e.nativeEvent;
          onChange(describe(m.applicationCount, m.categoryCount, m.webDomainCount));
        }}
      />
      <Text style={[styles.muted, local.summary]}>
        {value && value.count > 0 ? `Ausgewählt: ${value.summary}` : 'Noch nichts ausgewählt'}
      </Text>
    </View>
  );
}

const local = StyleSheet.create({
  wrap: { flex: 1, minHeight: 420 },
  fallback: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  picker: { flex: 1, width: '100%', backgroundColor: colors.bg },
  summary: { textAlign: 'center', paddingVertical: 8 },
});
