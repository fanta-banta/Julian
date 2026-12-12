import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { formatMinutesDe } from './logic/rules';
import { colors, fonts } from './ui';

export type RobotInfo = {
  name: string;
  weekly: boolean;
  limitReached: boolean;
  /** Restzeit in Minuten, null = unbekannt (iPhone) */
  remaining: number | null;
  /** Minuten, die noch auf dem Zeit-Konto liegen */
  konto: number;
  ticketsLeft: number;
  /** Aus dem letzten Zeitraum übertragen */
  carry: number;
  /** Gesamtzeit im Zeitraum */
  allowed: number;
};

/** Satzende ohne doppelten Punkt ("Min." endet schon mit einem) */
const dot = (t: string) => (t.endsWith('.') ? t : `${t}.`);

/** Was der Roboter in der Sprechblase sagt */
export function robotMessage(i: RobotInfo): string {
  const hi = i.name.trim() ? `Hi ${i.name.trim()}!` : 'Hi!';
  const period = i.weekly ? 'diese Woche' : 'heute';
  if (i.limitReached) {
    if (i.ticketsLeft > 0)
      return `${hi} Deine Zeit für ${period} ist aufgebraucht. Du hast noch ${i.ticketsLeft} ${i.ticketsLeft === 1 ? 'Ticket' : 'Tickets'}.`;
    return `${hi} Deine Zeit für ${period} ist aufgebraucht. ${i.weekly ? 'Am Montag' : 'Morgen'} geht es weiter.`;
  }
  const saved = i.carry > 0 ? ` ${dot(`Gespart vom letzten Mal: ${formatMinutesDe(i.carry)}`)}` : '';
  if (i.remaining == null)
    return `${hi} Deine Zeit läuft noch. Du hast ${period} ${formatMinutesDe(i.allowed)} insgesamt.${saved}`;
  if (i.konto > 0 && i.konto >= i.remaining)
    return `${hi} ${dot(`Auf deinem Zeit-Konto sind noch ${formatMinutesDe(i.remaining)}`)} Sie laufen nur, solange eine begrenzte App offen ist.${saved}`;
  const konto = i.konto > 0 ? ` Davon ${formatMinutesDe(i.konto)} auf deinem Zeit-Konto.` : '';
  return `${hi} ${dot(`Du hast ${period} noch ${formatMinutesDe(i.remaining)}`)}${konto}${saved}`;
}

/** Kleiner Roboter mit Sprechblase, kommt beim Öffnen von links ins Bild */
export function Robot({ message }: { message: string }) {
  const slide = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(slide, { toValue: 1, useNativeDriver: false, friction: 7, tension: 50 }).start();
  }, [slide]);
  const translateX = slide.interpolate({ inputRange: [0, 1], outputRange: [-90, 0] });

  return (
    <View style={s.row}>
      <Animated.View style={[s.robot, { opacity: slide, transform: [{ translateX }] }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={s.antennaBall} />
        <View style={s.antenna} />
        <View style={s.head}>
          <View style={s.eyes}>
            <View style={s.eye} />
            <View style={s.eye} />
          </View>
          <View style={s.mouth} />
        </View>
        <View style={s.neck} />
        <View style={s.body}>
          <View style={s.light} />
        </View>
      </Animated.View>
      <Animated.View style={[s.bubbleWrap, { opacity: slide }]}>
        <View style={s.tail} />
        <View style={s.bubble} accessibilityRole="text" accessibilityLabel={`Roboter sagt: ${message}`}>
          <Text style={s.bubbleText}>{message}</Text>
        </View>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 14, marginLeft: -6 },
  robot: { width: 54, alignItems: 'center' },
  antennaBall: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.beigeDeep },
  antenna: { width: 2, height: 7, backgroundColor: colors.primary },
  head: {
    width: 44,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyes: { flexDirection: 'row', gap: 10 },
  eye: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.beige },
  mouth: { width: 14, height: 3, borderRadius: 2, backgroundColor: colors.onPrimaryMuted, marginTop: 5 },
  neck: { width: 10, height: 3, backgroundColor: colors.primaryDeep },
  body: {
    width: 34,
    height: 22,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  light: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.beige },
  bubbleWrap: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', marginBottom: 18 },
  tail: {
    width: 12,
    height: 12,
    backgroundColor: colors.card,
    transform: [{ rotate: '45deg' }],
    marginRight: -7,
    marginBottom: 10,
    borderRadius: 2,
  },
  bubble: { flex: 1, backgroundColor: colors.card, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 },
  bubbleText: { fontFamily: fonts.medium, color: colors.text, fontSize: 14, lineHeight: 20 },
});
