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

function ArtLimit() {
  return (
    <View style={art.limit}>
      <Text style={art.limitNumber}>1 Std.</Text>
      <View style={art.limitTrack}>
        <View style={art.limitFill} />
      </View>
      <View style={art.limitScale}>
        <Text style={art.scaleText}>0</Text>
        <Text style={art.scaleText}>heute</Text>
      </View>
    </View>
  );
}

function ArtTickets() {
  return (
    <View style={art.tickets}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={[art.ticket, { transform: [{ rotate: `${(i - 1) * 7}deg` }], marginTop: i === 1 ? 0 : 14 }]}>
          <View style={[art.notch, { left: -8 }]} />
          <View style={[art.notch, { right: -8 }]} />
          <Text style={art.ticketValue}>+10</Text>
          <Text style={art.ticketUnit}>Minuten</Text>
        </View>
      ))}
    </View>
  );
}

function ArtParents() {
  return (
    <View style={art.gift}>
      <Text style={art.giftValue}>+30</Text>
      <Text style={art.giftLabel}>Minuten von Mama</Text>
    </View>
  );
}

const SLIDES = [
  {
    art: ArtLogo,
    title: 'Deine Zeit gehört dir.',
    text: 'Keine Zeit hilft dir, weniger am Handy zu hängen und mehr aus deinem Tag zu machen.',
  },
  {
    art: ArtLimit,
    title: 'Ein Limit für alles, was dich ablenkt.',
    text: 'Du wählst die Apps und legst fest, wie viel Zeit sie am Tag oder in der Woche bekommen. Danach ist Pause.',
  },
  {
    art: ArtTickets,
    title: 'Tickets für knappe Tage.',
    text: 'Jedes Ticket bringt dir extra Zeit. Wie viele es pro Woche gibt und wie lang sie sind, legt ihr selbst fest.',
  },
  {
    art: ArtParents,
    title: 'Im Notfall sind deine Eltern da.',
    text: 'Frag sie per E-Mail um mehr Zeit. Sie entscheiden von überall, wie viel, und die Zeit kommt sofort bei dir an.',
  },
];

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
        <Text style={local.brand}>Keine Zeit</Text>
        {!last && (
          <Pressable onPress={onDone} accessibilityRole="button" hitSlop={12}>
            <Text style={local.skip}>Überspringen</Text>
          </Pressable>
        )}
      </View>

      <View style={local.flex} onLayout={onLayout}>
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
    paddingTop: 12,
  },
  brand: { fontFamily: fonts.display, color: colors.beige, fontSize: 18 },
  skip: { fontFamily: fonts.medium, color: colors.onPrimaryMuted, fontSize: 15 },
  slide: { paddingHorizontal: 28 },
  artBox: { height: 220, justifyContent: 'center', alignItems: 'flex-start', marginBottom: 36 },
  title: { fontFamily: fonts.display, color: colors.onPrimary, fontSize: 36, lineHeight: 42, maxWidth: 340 },
  text: {
    fontFamily: fonts.body,
    color: colors.onPrimaryMuted,
    fontSize: 17,
    lineHeight: 26,
    marginTop: 16,
    maxWidth: 340,
  },
  bottom: { paddingHorizontal: 28, paddingBottom: 12, gap: 24 },
  dots: { flexDirection: 'row', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(239,230,210,0.25)' },
  dotOn: { width: 28, backgroundColor: colors.beige },
});

const art = StyleSheet.create({
  limit: { width: 260 },
  limitNumber: { fontFamily: fonts.display, color: colors.onPrimary, fontSize: 72, lineHeight: 80 },
  limitTrack: { height: 3, backgroundColor: 'rgba(239,230,210,0.2)', marginTop: 18, borderRadius: 2 },
  limitFill: { height: 3, width: '68%', backgroundColor: colors.beige, borderRadius: 2 },
  limitScale: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  scaleText: { fontFamily: fonts.body, color: colors.onPrimaryMuted, fontSize: 12 },
  tickets: { flexDirection: 'row', gap: 10 },
  ticket: {
    width: 84,
    height: 112,
    borderRadius: 12,
    backgroundColor: colors.beige,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  notch: {
    position: 'absolute',
    top: '50%',
    marginTop: -8,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  ticketValue: { fontFamily: fonts.display, color: colors.primary, fontSize: 30 },
  ticketUnit: { fontFamily: fonts.medium, color: colors.primary, fontSize: 11, marginTop: 2 },
  gift: {
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 1,
    borderColor: 'rgba(239,230,210,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftValue: { fontFamily: fonts.display, color: colors.beige, fontSize: 64, lineHeight: 72 },
  giftLabel: { fontFamily: fonts.medium, color: colors.onPrimaryMuted, fontSize: 13 },
});
