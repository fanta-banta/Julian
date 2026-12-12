import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  CODE_LENGTH,
  isAttemptLocked,
  LOCKOUT_MINUTES,
  normalizeCode,
  registerFailedAttempt,
  remainingAttempts,
} from './logic/parentCode';
import { storage } from './storage';
import { Button, colors, fonts, Logo } from './ui';

type Tone = 'light' | 'dark';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

/** Punkte und Zahlenfeld wie beim Sperrbildschirm des iPhones */
export function PinPad({
  value,
  onChange,
  tone = 'light',
  disabled,
  length = CODE_LENGTH,
}: {
  value: string;
  onChange: (v: string) => void;
  tone?: Tone;
  disabled?: boolean;
  /** Anzahl Ziffern des Codes */
  length?: number;
}) {
  const fg = tone === 'dark' ? colors.onPrimary : colors.primary;
  // Tasten als feine Ringe, gefüllte Punkte in Amber (dunkel) bzw. Kirsch (hell)
  const ring = tone === 'dark' ? colors.onPrimaryLine : colors.line;
  const filled = tone === 'dark' ? colors.amber : colors.primary;
  const pressedBg = tone === 'dark' ? 'rgba(248,242,239,0.12)' : colors.tint;
  const press = (k: string) => {
    if (disabled) return;
    if (k === 'del') onChange(value.slice(0, -1));
    else if (k && value.length < length) onChange(value + k);
  };
  return (
    <View style={pin.wrap}>
      <View style={pin.dots} accessibilityLabel={`${value.length} von ${length} Ziffern eingegeben`}>
        {Array.from({ length }).map((_, i) => (
          <View
            key={i}
            style={[pin.dot, { borderColor: i < value.length ? filled : fg }, i < value.length && { backgroundColor: filled }]}
          />
        ))}
      </View>
      <View style={pin.grid}>
        {KEYS.map((k, i) =>
          k === '' ? (
            <View key={i} style={pin.key} />
          ) : (
            <Pressable
              key={i}
              onPress={() => press(k)}
              accessibilityRole="button"
              accessibilityLabel={k === 'del' ? 'Löschen' : `Ziffer ${k}`}
              style={({ pressed }) => [
                pin.key,
                k !== 'del' && { borderWidth: 1, borderColor: ring },
                pressed && { backgroundColor: pressedBg },
              ]}
            >
              <Text style={[k === 'del' ? pin.delText : pin.keyText, { color: fg }]}>
                {k === 'del' ? 'Löschen' : k}
              </Text>
            </Pressable>
          ),
        )}
      </View>
    </View>
  );
}

export type CodeCheck = { ok: true } | { ok: false; message: string };

/** Prüft den Bildschirmcode der Eltern, inklusive Pause nach zu vielen Fehlversuchen */
export async function checkParentCode(code: string): Promise<CodeCheck> {
  const now = Date.now();
  const attempts = await storage.loadAttempts();
  if (isAttemptLocked(attempts, now)) {
    return { ok: false, message: `Zu viele Versuche. Bitte warte ${LOCKOUT_MINUTES} Minuten.` };
  }
  const stored = await storage.loadParentPassword();
  if (stored && normalizeCode(stored) === normalizeCode(code)) {
    await storage.saveAttempts({ failed: 0, lockedUntil: null });
    return { ok: true };
  }
  const next = registerFailedAttempt(attempts, now);
  await storage.saveAttempts(next);
  if (isAttemptLocked(next, now)) {
    return { ok: false, message: `Zu viele Versuche. Bitte warte ${LOCKOUT_MINUTES} Minuten.` };
  }
  const left = remainingAttempts(next, now);
  return { ok: false, message: `Falscher Code. Noch ${left} ${left === 1 ? 'Versuch' : 'Versuche'}.` };
}

/**
 * Bildschirm-Sperre: ganzflächig in Nachtblau. Ein Elternteil gibt den Bildschirmcode ein,
 * erst dann wird die Aktion ausgeführt.
 */
export function CodeLock({
  title,
  subtitle,
  demoCode,
  onVerified,
  onCancel,
}: {
  title: string;
  subtitle?: string;
  /** Nur in der Vorschau: Code wird angezeigt und kann eingesetzt werden */
  demoCode?: string;
  onVerified: () => void | Promise<void>;
  onCancel: () => void;
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Länge des gespeicherten Codes (die Eltern haben 4 bis 8 Ziffern gewählt)
  const [length, setLength] = useState(CODE_LENGTH);
  useEffect(() => {
    storage.loadParentPassword().then((c) => c && setLength(normalizeCode(c).length));
  }, []);

  useEffect(() => {
    if (code.length !== length || busy) return;
    let alive = true;
    setBusy(true);
    checkParentCode(code).then(async (r) => {
      if (!alive) return;
      if (r.ok) {
        await onVerified();
      } else {
        setError(r.message);
        setCode('');
      }
      if (alive) setBusy(false);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  return (
    <View style={lock.root} accessibilityViewIsModal>
      <View style={lock.head}>
        <Logo size={44} />
        <Text style={lock.eyebrow}>Bildschirmcode</Text>
        <Text style={lock.title}>{title}</Text>
        {subtitle ? <Text style={lock.subtitle}>{subtitle}</Text> : null}
        <Text style={[lock.error, !error && { opacity: 0 }]} accessibilityLiveRegion="polite">
          {error ?? ' '}
        </Text>
      </View>
      <PinPad
        value={code}
        onChange={(v) => {
          setError(null);
          setCode(v);
        }}
        tone="dark"
        disabled={busy}
        length={length}
      />
      <View style={lock.foot}>
        {demoCode ? (
          <Button
            label="Vorschau: Code einsetzen"
            variant="outlineLight"
            onPress={async () => setCode((await storage.loadParentPassword()) ?? demoCode)}
          />
        ) : null}
        <Pressable onPress={onCancel} accessibilityRole="button" style={lock.cancel}>
          <Text style={lock.cancelText}>Abbrechen</Text>
        </Pressable>
      </View>
    </View>
  );
}

const pin = StyleSheet.create({
  wrap: { alignItems: 'center' },
  dots: { flexDirection: 'row', gap: 14, marginBottom: 30 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5 },
  grid: { width: 276, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 },
  key: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38 },
  delText: { fontFamily: fonts.semibold, fontSize: 13 },
});

const lock = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.primary,
    paddingHorizontal: 28,
    paddingTop: 56,
    paddingBottom: 28,
    justifyContent: 'space-between',
  },
  head: { alignItems: 'center' },
  eyebrow: {
    fontFamily: fonts.bold,
    fontSize: 11,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
    color: colors.amber,
    marginTop: 20,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 38,
    letterSpacing: -0.4,
    color: colors.onPrimary,
    textAlign: 'center',
    marginTop: 10,
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.onPrimaryMuted,
    textAlign: 'center',
    marginTop: 8,
  },
  error: { fontFamily: fonts.medium, fontSize: 14, color: '#F4C9A0', marginTop: 14, textAlign: 'center' },
  foot: { gap: 4 },
  cancel: { alignItems: 'center', paddingVertical: 16 },
  cancelText: { fontFamily: fonts.medium, fontSize: 16, color: colors.onPrimaryMuted },
});
