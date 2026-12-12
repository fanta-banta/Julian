import React from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/** Farben: elegantes Dunkelblau und dunkles Beige */
export const colors = {
  primary: '#1D2E4D', // Hauptfarbe (Nachtblau)
  primaryDeep: '#131E33',
  beige: '#C9B68E', // dunkles Beige (Akzent)
  beigeDeep: '#A8935F',
  bg: '#E6DCC6', // Hintergrund
  card: '#F2EBDD',
  onPrimary: '#EFE6D2', // Text auf Blau
  onPrimaryMuted: 'rgba(239,230,210,0.72)',
  text: '#1D2E4D',
  muted: '#6B6550',
  line: 'rgba(29,46,77,0.14)',
  border: 'rgba(29,46,77,0.14)',
  danger: '#7A2E22',
};

/** Schriften: Fraunces (Überschriften) und Inter (Text). Werden in App.tsx geladen. */
export const fonts = {
  display: 'Fraunces_500Medium',
  displayStrong: 'Fraunces_600SemiBold',
  body: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
};

const appIcon = require('../assets/icon.png');

export function Logo({ size = 96 }: { size?: number }) {
  return <Image source={appIcon} style={{ width: size, height: size, borderRadius: size * 0.24 }} accessibilityLabel="Keine Zeit" />;
}

function Progress({ step, total }: { step: number; total: number }) {
  return (
    <View style={styles.progress} accessibilityLabel={`Schritt ${step} von ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.progressPart, i < step && styles.progressPartOn]} />
      ))}
    </View>
  );
}

export function Screen({
  step,
  totalSteps,
  eyebrow,
  title,
  subtitle,
  children,
  footer,
  scrollable = true,
}: {
  step?: number;
  totalSteps?: number;
  /** kleine Zeile über dem Titel */
  eyebrow?: string;
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  scrollable?: boolean;
}) {
  const header = (
    <>
      {step != null && totalSteps != null && <Progress step={step} total={totalSteps} />}
      {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </>
  );
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {scrollable ? (
        <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
          {header}
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.body, styles.bodyContent]}>
          {header}
          <View style={styles.flex}>{children}</View>
        </View>
      )}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'light' | 'outlineLight';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
}) {
  const isDisabled = disabled || loading;
  const filled = variant === 'primary' || variant === 'danger' || variant === 'outlineLight';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled }}
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && styles.buttonPrimary,
        variant === 'danger' && styles.buttonDanger,
        variant === 'secondary' && styles.buttonSecondary,
        variant === 'light' && styles.buttonLight,
        variant === 'ghost' && styles.buttonGhost,
        variant === 'outlineLight' && styles.buttonOutlineLight,
        isDisabled && styles.buttonDisabled,
        pressed && !isDisabled && styles.buttonPressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={filled ? colors.onPrimary : colors.primary} />
      ) : (
        <Text
          style={[
            styles.buttonText,
            filled && styles.buttonTextFilled,
            variant === 'ghost' && styles.buttonTextGhost,
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.muted} style={styles.input} accessibilityLabel={label} {...input} />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function WarningBox({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.warning} accessibilityRole="alert">
      <Text style={styles.warningTitle}>{title}</Text>
      <Text style={styles.warningText}>{children}</Text>
    </View>
  );
}

/** Kleiner runder Status-Punkt mit Haken */
export function CheckDot({ on, size = 22 }: { on: boolean; size?: number }) {
  return (
    <View
      style={[
        styles.dot,
        { width: size, height: size, borderRadius: size / 2 },
        on && styles.dotOn,
      ]}
    >
      {on && <Text style={[styles.dotMark, { fontSize: size * 0.6 }]}>✓</Text>}
    </View>
  );
}

/** Tickets als kleine Eintrittskarten mit seitlichen Kerben */
export function TicketIcons({
  left,
  total,
  minutes = 10,
  on = 'card',
}: {
  left: number;
  total: number;
  minutes?: number;
  on?: 'card' | 'bg';
}) {
  const notchColor = on === 'bg' ? colors.bg : colors.card;
  // Ab 5 Tickets in zwei Reihen, damit jedes Ticket lesbar bleibt
  const wrap = total > 4;
  return (
    <View style={styles.tickets} accessibilityLabel={`${left} von ${total} Tickets übrig`}>
      {Array.from({ length: total }, (_, i) => {
        const used = i >= left;
        return (
          <View key={i} style={[styles.ticket, wrap && styles.ticketWrapped, used && styles.ticketUsed]}>
            {!used && <View style={[styles.notch, styles.notchLeft, { backgroundColor: notchColor }]} />}
            {!used && <View style={[styles.notch, styles.notchRight, { backgroundColor: notchColor }]} />}
            <Text style={[styles.ticketValue, used && styles.ticketTextUsed]}>+{minutes}</Text>
            <Text style={[styles.ticketUnit, used && styles.ticketTextUsed]}>{used ? 'genutzt' : 'Minuten'}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** Auswahl-Chips (z. B. Minuten) */
export function Chips<T extends string | number>({
  options,
  value,
  onChange,
  format,
}: {
  options: T[];
  value: T;
  onChange: (v: T) => void;
  format: (v: T) => string;
}) {
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const on = o === value;
        return (
          <Pressable
            key={String(o)}
            onPress={() => onChange(o)}
            style={[styles.chip, on && styles.chipOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
          >
            <Text style={[styles.chipText, on && styles.chipTextOn]}>{format(o)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}


const bodyText: TextStyle = { fontFamily: fonts.body, color: colors.text, fontSize: 16, lineHeight: 24 };

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 32 },
  progress: { flexDirection: 'row', gap: 6, marginBottom: 28 },
  progressPart: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.line },
  progressPartOn: { backgroundColor: colors.primary },
  eyebrow: { fontFamily: fonts.medium, color: colors.beigeDeep, fontSize: 14, marginBottom: 6 },
  title: { fontFamily: fonts.display, color: colors.text, fontSize: 34, lineHeight: 40, marginBottom: 10 },
  subtitle: { ...bodyText, color: colors.muted, marginBottom: 28 },
  text: bodyText,
  muted: { fontFamily: fonts.body, color: colors.muted, fontSize: 14, lineHeight: 21 },
  label: { fontFamily: fonts.medium, color: colors.muted, fontSize: 13, marginBottom: 6 },
  hint: { fontFamily: fonts.body, color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 6 },
  footer: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 8, gap: 4, backgroundColor: colors.bg },
  button: {
    minHeight: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonDanger: { backgroundColor: colors.danger },
  buttonSecondary: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.primary },
  buttonLight: { backgroundColor: colors.onPrimary },
  buttonOutlineLight: { backgroundColor: 'transparent', borderWidth: 1, borderColor: 'rgba(239,230,210,0.45)' },
  buttonGhost: { backgroundColor: 'transparent', minHeight: 48 },
  buttonDisabled: { opacity: 0.35 },
  buttonPressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  buttonText: { fontFamily: fonts.semibold, fontSize: 16, color: colors.primary },
  buttonTextFilled: { color: colors.onPrimary },
  buttonTextGhost: { fontFamily: fonts.medium, color: colors.muted },
  field: { marginBottom: 18 },
  input: {
    backgroundColor: colors.card,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    fontFamily: fonts.body,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.line,
  },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 20, marginBottom: 12 },
  warning: {
    borderRadius: 18,
    padding: 18,
    marginVertical: 14,
    borderWidth: 1,
    borderColor: colors.beigeDeep,
    backgroundColor: 'rgba(201,182,142,0.25)',
  },
  warningTitle: { fontFamily: fonts.displayStrong, color: colors.text, fontSize: 18, marginBottom: 6 },
  warningText: { ...bodyText, fontSize: 15, lineHeight: 22 },
  dot: { borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  dotMark: { color: colors.onPrimary, fontFamily: fonts.semibold, marginTop: -1 },
  tickets: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 10 },
  ticket: {
    flex: 1,
    backgroundColor: colors.beige,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    overflow: 'hidden',
  },
  ticketWrapped: { flexGrow: 0, flexShrink: 0, flexBasis: '22%' },
  ticketUsed: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.line, borderStyle: 'dashed' },
  notch: { position: 'absolute', top: '50%', width: 14, height: 14, borderRadius: 7, marginTop: -7 },
  notchLeft: { left: -7 },
  notchRight: { right: -7 },
  ticketValue: { fontFamily: fonts.displayStrong, fontSize: 22, color: colors.primary },
  ticketUnit: { fontFamily: fonts.medium, fontSize: 11, color: colors.primary, marginTop: 1 },
  ticketTextUsed: { color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontFamily: fonts.medium, color: colors.text, fontSize: 14 },
  chipTextOn: { color: colors.onPrimary },
});
