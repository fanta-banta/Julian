import type React from 'react';
import { createDemoRemote, httpRemote, type RemoteClient } from '../remote';
import { AppPicker } from './AppPicker';
import { demoScreenTime, DemoAppPicker } from './demo';
import { screenTime } from './screenTime';
import type { AppPickerProps, ScreenTimeAdapter } from './types';

export type Runtime = {
  demo: boolean;
  adapter: ScreenTimeAdapter;
  Picker: React.ComponentType<AppPickerProps>;
  /** Darf die App-Auswahl in einer ScrollView liegen? (Apples Auswahl braucht eigenen Platz) */
  pickerScrollable: boolean;
  /** Bitte um mehr Zeit per E-Mail an die Eltern */
  remote: RemoteClient;
  /** Nur Vorschau: simuliert die Antwort der Eltern */
  simulateParentAnswer?: (minutes: number | null) => void;
};

const demoRemote = createDemoRemote();

export function getRuntime(demo: boolean): Runtime {
  if (demo) {
    return {
      demo,
      adapter: demoScreenTime,
      Picker: DemoAppPicker,
      pickerScrollable: true,
      remote: demoRemote,
      simulateParentAnswer: (m) => demoRemote.answer(m),
    };
  }
  return { demo, adapter: screenTime, Picker: AppPicker, pickerScrollable: false, remote: httpRemote };
}
