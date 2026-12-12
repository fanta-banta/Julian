import React, { useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, colors, fonts, Logo } from '../ui';

/** Kleine, ruhige Bilder für jede Folie (nur aus Formen gebaut, keine Emojis) */
function ArtLogo() {
  return <Logo size={120} />;
}

function ArtSchedule() {
  const rows: [string, string, boolean][] = [
    ['07:55', 'Mathe', false],
    ['08:45', 'Deutsch', false],
    ['09:50', 'Englisch', true],
    ['10:40', 'Bio', false],
  ];
  return (
    <View style={art.plan}>
      {rows.map(([t, s, off]) => (
        <View key={t} style={art.planRow}>
          <Text style={art.planTime}>{t}</Text>
          <Text style={[art.planSubject, off && art.planOff]}>{off ? `${s} entfällt` : s}</Text>
        </View>
      ))}
    </View>
  );
}

function ArtBadge({ value, label }: { value: string; label: string }) {
  return (
    <View style={art.gift}>
      <Text style={art.giftValue}>{value}</Text>
      <Text style={art.giftLabel}>{label}</Text>
    </View>
  );
}

const ArtFree = () => <ArtBadge value="Frei" label="Freistunde" />;
const ArtPhone = () => <ArtBadge value="110" label="Telefon geht immer" />;

const SLIDES = [
  {
    art: ArtLogo,
    title: 'Unterricht ist handyfrei.',
    text: 'Keine Zeit sperrt während der Schulstunden alle Apps. Danach gehört dein Handy wieder dir.',
  },
  {
    art: ArtSchedule,
    title: 'Der Stundenplan entscheidet.',
    text: 'Die Zeiten kommen direkt aus WebUntis. Ohne WebUntis legt ihr einfach feste Schulzeiten fest.',
  },
  {
    art: ArtFree,
    title: 'Freistunden bleiben frei.',
    text: 'Fällt eine Stunde aus oder hast du eine Freistunde, kannst du dein Handy ganz normal nutzen.',
  },
  {
    art: ArtPhone,
    title: 'Telefon geht immer.',
    text: 'Anrufe und der Notruf funktionieren auch im Unterricht. Änderungen gelten erst nach Ablauf der folgenden Woche.',
  },
]

export function Intro({ onDone }: { onDone: () => void }) {
  const scroller = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const [index, setIndex] = useState(0);
  const last = index === SLIDES.length - 1;

  const onLayout = (e: LayoutChangeEvent) => {
    setWidth(e.nativeEvent.layout.width);
    setHeight(e.nativeEvent.layout.height);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width > 0) setIndex(Math.round(e.nativeEvent.contentOffset.x / width));
  };
  const goTo = (i: number) => {
    scroller.current?.scrollTo({ x: i * width, animated: true });
    setIndex(i);
  };

  return (
    <SafeAreaView style={local.safe} edges={['top', 'bottom']}>
      <View style={local.top}>
        <View style={local.brandRow}>
          <Text style={local.brand}>Keine Zeit</Text>
          <Text style={local.counter}>
            {String(index + 1).padStart(2, '0')} / {String(SLIDES.length).padStart(2, '0')}
          </Text>
        </View>
        {!last && (
          <Pressable onPress={onDone} accessibilityRole="button" hitSlop={12}>
            <Text style={local.skip}>Überspringen</Text>
          </Pressable>
        )}
      </View>

      <View style={local.flex} onLayout={onLayout} testID="intro-slides">
        {width > 0 && (
          <ScrollView
            ref={scroller}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={onScroll}
            scrollEventThrottle={16}
          >
            {SLIDES.map((s, i) => (
              <View key={i} style={[local.slide, { width, height, paddingTop: Math.max(24, height * 0.14) }]} accessibilityLabel={`Folie ${i + 1} von ${SLIDES.length}`}>
                <View style={local.artBox}>
                  <s.art />
                </View>
                <Text style={local.title} selectable={false}>
                  {s.title}
                </Text>
                <Text style={local.text} selectable={false}>
                  {s.text}
                </Text>
              </View>
            ))}
          </ScrollView>
        )}
      </View>

      <View style={local.bottom}>
        <View style={local.dots}>
          {SLIDES.map((_, i) => (
            <Pressable key={i} onPress={() => goTo(i)} accessibilityLabel={`Zu Folie ${i + 1}`} hitSlop={8}>
              <View style={[local.dot, i === index && local.dotOn]} />
            </Pressable>
          ))}
        </View>
        <Button
          label={last ? 'Los geht’s' : 'Weiter'}
          variant="light"
          onPress={() => (last ? onDone() : goTo(index + 1))}
        />
      </View>
    </SafeAreaView>
  );
}

const local = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.primary },
  flex: { flex: 1 },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingTop: 14,
  },
  brand: { fontFamily: fonts.bold, color: colors.onPrimary, fontSize: 17, letterSpacing: -0.3 },
  brandRow: { flexDirection: 'row', alignItems: 'baseline', gap: 14 },
  counter: { fontFamily: fonts.medium, color: colors.onPrimaryMuted, fontSize: 13 },
  skip: { fontFamily: fonts.semibold, color: colors.onPrimaryMuted, fontSize: 14 },
  slide: { paddingHorizontal: 28, alignItems: 'center' },
  artBox: { height: 220, justifyContent: 'center', alignItems: 'center', marginBottom: 36 },
  title: {
    fontFamily: fonts.display,
    color: colors.onPrimary,
    fontSize: 38,
    lineHeight: 42,
    letterSpacing: -1.4,
    maxWidth: 340,
    textAlign: 'center',
  },
  text: {
    fontFamily: fonts.body,
    color: colors.onPrimaryMuted,
    fontSize: 17,
    lineHeight: 27,
    marginTop: 16,
    maxWidth: 320,
    textAlign: 'center',
  },
  bottom: { paddingHorizontal: 28, paddingBottom: 12, gap: 26 },
  dots: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(248,242,239,0.28)' },
  dotOn: { backgroundColor: colors.onPrimary },
});

const art = StyleSheet.create({
  plan: { width: 270, borderRadius: 24, backgroundColor: 'rgba(248,242,239,0.07)', paddingVertical: 8, paddingHorizontal: 18 },
  planRow: { flexDirection: 'row', alignItems: 'baseline', gap: 16, paddingVertical: 10 },
  planTime: { fontFamily: fonts.semibold, color: colors.amber, fontSize: 15, width: 52 },
  planSubject: { fontFamily: fonts.bold, color: colors.onPrimary, fontSize: 18 },
  planOff: { color: colors.onPrimaryMuted, textDecorationLine: 'line-through' },
  gift: {
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: 'rgba(248,242,239,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftValue: { fontFamily: fonts.display, color: colors.amber, fontSize: 64, lineHeight: 70, letterSpacing: -3 },
  giftLabel: { fontFamily: fonts.medium, color: colors.onPrimaryMuted, fontSize: 13, marginTop: 2 },
});
