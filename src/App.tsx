import { InstrumentSerif_400Regular } from '@expo-google-fonts/instrument-serif/400Regular';
import { InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif/400Regular_Italic';
import { Manrope_400Regular } from '@expo-google-fonts/manrope/400Regular';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { isLocked, Settings } from './logic/rules';
import { getRuntime } from './platform/runtime';
import { screenTime } from './platform/screenTime';
import { Dashboard } from './screens/Dashboard';
import { Emergency } from './screens/Emergency';
import { Intro } from './screens/Intro';
import { Onboarding } from './screens/Onboarding';
import { DialogHost } from './dialog';
import { storage } from './storage';
import { Button, Card, colors, fonts, Logo, Screen, styles } from './ui';

type Route = 'loading' | 'intro' | 'welcome' | 'unavailable' | 'onboarding' | 'dashboard' | 'emergency';

export default function App() {
  const nativeAvailable = useMemo(() => screenTime.isAvailable(), []);
  // Im Browser ist die App immer eine Vorschau (dort gibt es keine Bildschirmzeit-Schnittstelle).
  const [demo, setDemo] = useState(Platform.OS === 'web');
  const runtime = useMemo(() => getRuntime(demo), [demo]);
  const [route, setRoute] = useState<Route>('loading');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [fontsLoaded, fontError] = useFonts({
    InstrumentSerif_400Regular,
    InstrumentSerif_400Regular_Italic,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
  });

  useEffect(() => {
    Promise.all([storage.loadSettings(), storage.loadIntroSeen()]).then(([s, introSeen]) => {
      setSettings(s);
      if (s && (nativeAvailable || Platform.OS === 'web')) setRoute('dashboard');
      else setRoute(introSeen ? 'welcome' : 'intro');
    });
  }, [nativeAvailable]);

  const startChild = () => {
    if (!nativeAvailable && !demo) setRoute('unavailable');
    else setRoute(settings ? 'dashboard' : 'onboarding');
  };

  const startDemo = () => {
    setDemo(true);
    setRoute(settings ? 'dashboard' : 'onboarding');
  };

  const finishOnboarding = async (s: Settings, parentPassword: string) => {
    await storage.saveParentPassword(parentPassword);
    await storage.saveSettings(s);
    setSettings(s);
    setRoute('dashboard');
  };

  const changeSettings = () => {
    // Sicherheitsnetz: nur nach Ablauf der Sperre
    if (settings && isLocked(settings, new Date())) return;
    setRoute('onboarding');
  };

  const resetDemo = async () => {
    await storage.clearAll();
    setSettings(null);
    setRoute('intro');
  };

  let content: React.ReactNode;
  const currentRoute: Route = fontsLoaded || fontError ? route : 'loading';
  switch (currentRoute) {
    case 'loading':
      content = (
        <View style={local.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      );
      break;
    case 'intro':
      content = (
        <Intro
          onDone={async () => {
            await storage.saveIntroSeen();
            startChild();
          }}
        />
      );
      break;
    case 'welcome':
      content = (
        <SafeAreaView style={local.welcome} edges={['top', 'bottom']}>
          <View style={local.welcomeTop}>
            <Logo size={88} />
            <Text style={local.brand}>Keine{'\n'}Zeit</Text>
            <View style={local.rule} />
            <Text style={local.slogan}>nutz deine zeit.</Text>
          </View>
          <View style={local.welcomeButtons}>
            <Button label="Einrichtung starten" variant="light" onPress={startChild} />
          </View>
        </SafeAreaView>
      );
      break;
    case 'unavailable':
      content = (
        <Screen
          title="Keine Zeit"
          subtitle={screenTime.unavailableReason()}
          footer={
            <>
              <Button label="Vorschau ansehen" onPress={startDemo} />
              <Button label="Zurück" variant="ghost" onPress={() => setRoute('welcome')} />
            </>
          }
        >
          <Card>
            <Text style={styles.text}>
              In der Vorschau kannst du den ganzen Ablauf durchklicken. Es werden dabei aber keine Apps gesperrt.
            </Text>
          </Card>
        </Screen>
      );
      break;
    case 'onboarding':
      content = <Onboarding runtime={runtime} initial={settings} onDone={finishOnboarding} />;
      break;
    case 'emergency':
      content = <Emergency runtime={runtime} settings={settings!} onClose={() => setRoute('dashboard')} />;
      break;
    case 'dashboard':
      content = (
        <Dashboard
          runtime={runtime}
          settings={settings!}
          onChangeSettings={changeSettings}
          onEmergency={() => setRoute('emergency')}
          onResetDemo={demo ? resetDemo : undefined}
        />
      );
      break;
  }

  return (
    <SafeAreaProvider>
      <StatusBar style={currentRoute === 'welcome' || currentRoute === 'intro' ? 'light' : 'dark'} />
      {content}
      <DialogHost />
    </SafeAreaProvider>
  );
}

const local = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  welcome: { flex: 1, backgroundColor: colors.primary, paddingHorizontal: 28 },
  welcomeTop: { flex: 1, justifyContent: 'center', alignItems: 'flex-start' },
  brand: {
    fontFamily: fonts.display,
    color: colors.onPrimary,
    fontSize: 84,
    lineHeight: 80,
    letterSpacing: -1.5,
    marginTop: 40,
  },
  rule: { width: 40, height: 2, backgroundColor: colors.amber, marginTop: 22, marginBottom: 16 },
  slogan: { fontFamily: fonts.displayItalic, color: colors.onPrimaryMuted, fontSize: 26 },
  welcomeButtons: { paddingBottom: 12, gap: 10 },
});
