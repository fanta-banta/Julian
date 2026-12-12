import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import ScreenTimeAndroid, { InstalledApp } from '../../modules/screen-time-android';
import { CheckDot, colors, fonts, styles } from '../ui';
import type { AppPickerProps } from './types';

/** Android: Liste aller installierten Apps mit Startbildschirm-Symbol. */
export function AppPicker({ value, onChange }: AppPickerProps) {
  const [apps, setApps] = useState<InstalledApp[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const selected = useMemo(() => new Set(value?.packages ?? []), [value]);

  useEffect(() => {
    let alive = true;
    if (!ScreenTimeAndroid) {
      setError('Die App-Liste ist nur im eigenen Build verfügbar (nicht in Expo Go).');
      return;
    }
    ScreenTimeAndroid.getInstalledApps()
      .then((list) => alive && setApps(list))
      .catch((e) => alive && setError(String(e?.message ?? e)));
    return () => {
      alive = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!apps) return [];
    return q ? apps.filter((a) => a.label.toLowerCase().includes(q)) : apps;
  }, [apps, query]);

  const emit = (next: Set<string>) => {
    if (!apps) return;
    const chosen = apps.filter((a) => next.has(a.packageName));
    const names = chosen.map((a) => a.label);
    onChange({
      count: chosen.length,
      packages: chosen.map((a) => a.packageName),
      labels: names,
      summary: names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} und ${names.length - 3} weitere`,
    });
  };

  const toggle = (app: InstalledApp) => {
    const next = new Set(selected);
    if (next.has(app.packageName)) next.delete(app.packageName);
    else next.add(app.packageName);
    emit(next);
  };

  const allSelected = !!apps && apps.length > 0 && selected.size === apps.length;
  const toggleAll = () => emit(allSelected ? new Set() : new Set((apps ?? []).map((a) => a.packageName)));

  if (error) return <Text style={styles.text}>{error}</Text>;
  if (!apps) {
    return (
      <View style={local.center}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.muted}>Apps werden geladen …</Text>
      </View>
    );
  }

  return (
    <View style={local.wrap}>
      <TextInput
        style={local.search}
        placeholder="App suchen"
        placeholderTextColor={colors.muted}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
      />
      <View style={local.countRow}>
        <Text style={[styles.muted, local.count]}>
          {selected.size} von {apps.length} Apps ausgewählt
        </Text>
        <Pressable onPress={toggleAll} accessibilityRole="button">
          <Text style={local.all}>{allSelected ? 'Keine' : 'Alle auswählen'}</Text>
        </Pressable>
      </View>
      <FlatList
        data={filtered}
        keyExtractor={(a) => a.packageName}
        initialNumToRender={20}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => {
          const on = selected.has(item.packageName);
          return (
            <Pressable
              onPress={() => toggle(item)}
              style={local.row}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={item.label}
            >
              {item.icon ? <Image source={{ uri: item.icon }} style={local.icon} /> : <View style={local.icon} />}
              <Text style={local.label} numberOfLines={1}>
                {item.label}
              </Text>
              <CheckDot on={on} />
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const local = StyleSheet.create({
  wrap: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  search: {
    backgroundColor: colors.card,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 12,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
  },
  count: { marginVertical: 10 },
  countRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  all: { fontFamily: fonts.semibold, color: colors.primary, fontSize: 15, paddingVertical: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: colors.card,
    borderRadius: 14,
    marginBottom: 6,
  },
  icon: { width: 40, height: 40, borderRadius: 10, backgroundColor: colors.line },
  label: { flex: 1, fontFamily: fonts.medium, fontSize: 16, color: colors.text },
});
