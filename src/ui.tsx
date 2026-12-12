import React from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  StyleProp,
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

/**
 * Farben: Midnight Cherry (Hauptfarbe), Powder White (Flächen) und sparsam Amber (Akzente).
 * Die alten Namen (beige, beigeDeep) bleiben als Rollen erhalten: "Akzent auf dunkel" / "Akzent auf hell".
 */
export const colors = {
  primary: '#4A0E22', // Midnight Cherry
  primaryDeep: '#2C0714',
  primarySoft: '#6B1F3A',
  beige: '#F2B134', // Amber, Akzent auf Kirsch
  beigeDeep: '#946000', // Amber dunkel, lesbar auf Hell
  amber: '#F2B134',
  amberTint: 'rgba(242,177,52,0.16)',
  bg: '#F7F3F1', // Powder White
  card: '#FFFFFF',
  onPrimary: '#F8F2EF', // Text auf Kirsch
  onPrimaryMuted: 'rgba(248,242,239,0.68)',
  onPrimaryLine: 'rgba(248,242,239,0.16)',
  text: '#2B0A16',
  muted: '#7A6169',
  line: 'rgba(74,14,34,0.11)',
  border: 'rgba(74,14,34,0.11)',
  tint: 'rgba(74,14,34,0.05)',
  danger: '#A3193A',
  backdrop: 'rgba(44,7,20,0.62)',
};

/**
 * Schriften: alles in Manrope. Überschriften und große Zahlen sehr fett und eng gesetzt,
 * Text ruhig und leicht. Werden in App.tsx geladen.
 */
export const fonts = {
  display: 'Manrope_800ExtraBold',
  displayItalic: 'Manrope_700Bold',
  displayStrong: 'Manrope_800ExtraBold',
  body: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
};

/** Kleine farbige Zeile über Überschriften und an Kennzahlen (normale Schreibweise, ruhig) */
export const overline: TextStyle = {
  fontFamily: 'Manrope_600SemiBold',
  fontSize: 13,
  letterSpacing: 0,
};

const appIcon = require('../assets/icon.png');

export function Logo({ size = 96 }: { size?: number }) {
  return <Image source={appIcon} style={{ width: size, height: size, borderRadius: size * 0.24 }} accessibilityLabel="Keine Zeit" />;
}

function Progress({ step, total }: { step: number; total: number }) {
  return (
    <View style={styles.progressWrap} accessibilityLabel={`Schritt ${step} von ${total}`}>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${Math.round((step / total) * 100)}%` }]} />
      </View>
      <Text style={styles.progressText}>
        Schritt {step} von {total}
      </Text>
    </View>
  );
}

/** Sanfter Übergang: Inhalt blendet beim Erscheinen ein und gleitet ein kleines Stück nach oben */
export function FadeIn({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [v]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY }] }]}>{children}</Animated.View>;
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
          <FadeIn key={title}>
            {header}
            {children}
          </FadeIn>
        </ScrollView>
      ) : (
        <FadeIn key={title} style={[styles.body, styles.bodyContent]}>
          {header}
          <View style={styles.flex}>{children}</View>
        </FadeIn>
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

/** Tickets als kleine Eintrittskarten: Kirsch mit Amber-Wert, Kerben und Perforation */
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
            {!used && <View style={styles.perforation} />}
            <Text style={[styles.ticketUnit, used && styles.ticketTextUsed]}>{used ? 'genutzt' : 'Minuten'}</Text>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Große Zeitangabe: Zahlen in der Serifenschrift, Einheiten klein daneben.
 * Der Text ergibt zusammen genau formatMinutesDe(), z. B. "1 Std. 10 Min.".
 */
export function BigTime({
  minutes,
  size = 64,
  color = colors.text,
  unitColor,
  align = 'left',
}: {
  minutes: number;
  size?: number;
  color?: string;
  unitColor?: string;
  align?: 'left' | 'center';
}) {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  const parts: [string, string][] = m < 60 ? [[String(m), 'Min.']] : rest === 0 ? [[String(h), 'Std.']] : [[String(h), 'Std.'], [String(rest), 'Min.']];
  const unit: TextStyle = {
    fontFamily: fonts.semibold,
    fontSize: Math.round(size * 0.3),
    letterSpacing: -0.2,
    color: unitColor ?? color,
  };
  return (
    <Text
      style={{ fontFamily: fonts.display, fontSize: size, lineHeight: size * 1.08, letterSpacing: -size * 0.045, color, textAlign: align }}
      accessibilityLiveRegion="polite"
    >
      {parts.map(([n, u], i) => (
        <React.Fragment key={u}>
          {i > 0 ? ' ' : ''}
          {n}
          <Text style={unit}>{' ' + u}</Text>
        </React.Fragment>
      ))}
    </Text>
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
  bodyContent: { paddingHorizontal: 22, paddingTop: 14, paddingBottom: 40 },
  progressWrap: { marginBottom: 34 },
  progressText: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 10 },
  progressTotal: {},
  progressTrack: { height: 4, backgroundColor: colors.line, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: 4, backgroundColor: colors.primary, borderRadius: 2 },
  eyebrow: { ...overline, color: colors.beigeDeep, marginBottom: 6 },
  title: {
    fontFamily: fonts.display,
    color: colors.text,
    fontSize: 34,
    lineHeight: 38,
    letterSpacing: -1.1,
    marginBottom: 12,
  },
  subtitle: { fontFamily: fonts.body, color: colors.muted, fontSize: 17, lineHeight: 25, marginBottom: 32 },
  text: bodyText,
  muted: { fontFamily: fonts.body, color: colors.muted, fontSize: 14, lineHeight: 21 },
  label: { fontFamily: fonts.semibold, fontSize: 13, color: colors.muted, marginBottom: 8 },
  hint: { fontFamily: fonts.body, color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 8 },
  footer: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 2,
    backgroundColor: 'rgba(247,243,241,0.94)',
  },
  button: {
    minHeight: 52,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 26,
  },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonDanger: { backgroundColor: colors.danger },
  buttonSecondary: { backgroundColor: colors.tint },
  buttonLight: { backgroundColor: colors.onPrimary },
  buttonOutlineLight: { backgroundColor: 'rgba(248,242,239,0.12)' },
  buttonGhost: { backgroundColor: 'transparent', minHeight: 44 },
  buttonDisabled: { opacity: 0.3 },
  buttonPressed: { opacity: 0.8 },
  buttonText: { fontFamily: fonts.semibold, fontSize: 16, color: colors.primary },
  buttonTextFilled: { color: colors.onPrimary },
  buttonTextGhost: { fontFamily: fonts.semibold, color: colors.primarySoft },
  field: { marginBottom: 20 },
  input: {
    backgroundColor: colors.card,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 15,
    fontSize: 17,
    fontFamily: fonts.medium,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.line,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 28,
    padding: 26,
    marginBottom: 16,
  },
  warning: {
    borderRadius: 22,
    padding: 22,
    marginVertical: 14,
    backgroundColor: colors.amberTint,
  },
  warningTitle: { fontFamily: fonts.bold, color: colors.text, fontSize: 16, marginBottom: 6 },
  warningText: { ...bodyText, fontSize: 15, lineHeight: 23 },
  dot: { borderWidth: 1.5, borderColor: 'rgba(74,14,34,0.22)', alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  dotMark: { color: colors.onPrimary, fontFamily: fonts.bold, marginTop: -1 },
  tickets: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 14 },
  ticket: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 18,
    paddingVertical: 16,
    alignItems: 'center',
    overflow: 'hidden',
  },
  ticketWrapped: { flexGrow: 0, flexShrink: 0, flexBasis: '22%' },
  ticketUsed: { backgroundColor: colors.tint },
  notch: { position: 'absolute', top: '50%', width: 14, height: 14, borderRadius: 7, marginTop: -7 },
  notchLeft: { left: -7 },
  notchRight: { right: -7 },
  perforation: {
    alignSelf: 'stretch',
    marginHorizontal: 14,
    marginVertical: 7,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(248,242,239,0.25)',
  },
  ticketValue: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26, letterSpacing: -0.6, color: colors.amber },
  ticketUnit: { fontFamily: fonts.medium, fontSize: 11, color: colors.onPrimaryMuted },
  ticketTextUsed: { color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: colors.tint,
  },
  chipOn: { backgroundColor: colors.primary },
  chipText: { fontFamily: fonts.semibold, color: colors.text, fontSize: 14 },
  chipTextOn: { color: colors.onPrimary },
});
