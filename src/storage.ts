import { normalizeSchool, SchoolBlock, SchoolSettings } from './logic/school';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStoreNative from 'expo-secure-store';
import { Platform } from 'react-native';
import type { AttemptState } from './logic/parentCode';
import { normalizeParentOptions, type ParentOptions, type PeriodLog } from './logic/parentOptions';
import type { CreditState, Settings, TicketState } from './logic/rules';

const KEYS = {
  settings: 'keinezeit:settings:v1',
  tickets: 'keinezeit:tickets:v1',
  credits: 'keinezeit:credits:v1',
  attempts: 'keinezeit:attempts:v1',
  intro: 'keinezeit:intro:v1',
  device: 'keinezeit:device:v1',
  applied: 'keinezeit:applied:v1',
  parentOptions: 'keinezeit:parentOptions:v1',
  periodLog: 'keinezeit:periodLog:v1',
  lastSeen: 'keinezeit:lastSeen:v1',
  school: 'keinezeit:school:v1',
  schoolPlan: 'keinezeit:schoolPlan:v1',
};
/** Eltern-Passwort liegt im sicheren Speicher (Keychain / Keystore) */
const PASSWORD_KEY = 'keinezeit.parentPassword';
/** Schlüssel, mit dem sich das Handy beim Freigabe-Server ausweist */
const DEVICE_SECRET_KEY = 'keinezeit.deviceSecret';

/** Anmeldung beim Freigabe-Server (für welche Eltern-Adresse) */
export type SchoolPlanCache = {
  fetchedAt: number;
  blocks: SchoolBlock[];
  /** Anzahl Stunden / davon ausgefallen (nur zur Anzeige) */
  lessons: number;
  cancelled: number;
  error?: string;
  triedAt?: number;
};
export type DeviceInfo = { deviceId: string; parentEmail: string };

// Im Browser (Vorschau) gibt es keinen sicheren Speicher; dort reicht der normale Speicher.
const SecureStore =
  Platform.OS === 'web'
    ? {
        getItemAsync: (k: string) => AsyncStorage.getItem(k),
        setItemAsync: (k: string, v: string) => AsyncStorage.setItem(k, v),
        deleteItemAsync: (k: string) => AsyncStorage.removeItem(k),
      }
    : SecureStoreNative;

async function readJson<T>(key: string): Promise<T | null> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
const writeJson = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value));

export const storage = {
  loadSettings: () => readJson<Settings>(KEYS.settings),
  saveSettings: (s: Settings) => writeJson(KEYS.settings, s),
  loadTickets: () => readJson<TicketState>(KEYS.tickets),
  saveTickets: (t: TicketState) => writeJson(KEYS.tickets, t),
  loadCredits: () => readJson<CreditState>(KEYS.credits),
  saveCredits: (c: CreditState) => writeJson(KEYS.credits, c),
  loadAttempts: () => readJson<AttemptState>(KEYS.attempts),
  saveAttempts: (a: AttemptState) => writeJson(KEYS.attempts, a),
  loadIntroSeen: async () => (await AsyncStorage.getItem(KEYS.intro)) === '1',
  saveIntroSeen: () => AsyncStorage.setItem(KEYS.intro, '1'),
  loadParentPassword: () => SecureStore.getItemAsync(PASSWORD_KEY),
  saveParentPassword: (pw: string) => SecureStore.setItemAsync(PASSWORD_KEY, pw),
  loadDevice: () => readJson<DeviceInfo>(KEYS.device),
  async saveDevice(d: DeviceInfo, secret: string) {
    await SecureStore.setItemAsync(DEVICE_SECRET_KEY, secret);
    await writeJson(KEYS.device, d);
  },
  loadDeviceSecret: () => SecureStore.getItemAsync(DEVICE_SECRET_KEY),
  /** Schon gutgeschriebene Eltern-Antworten (damit nichts doppelt zählt) */
  loadAppliedIds: async () => (await readJson<string[]>(KEYS.applied)) ?? [],
  saveAppliedIds: (ids: string[]) => writeJson(KEYS.applied, ids.slice(-100)),
  loadParentOptions: async () => normalizeParentOptions(await readJson<ParentOptions>(KEYS.parentOptions)),
  saveParentOptions: (o: ParentOptions) => writeJson(KEYS.parentOptions, o),
  loadPeriodLog: () => readJson<PeriodLog>(KEYS.periodLog),
  savePeriodLog: (l: PeriodLog) => writeJson(KEYS.periodLog, l),
  /** Späteste Uhrzeit, die die App je gesehen hat (ms). Erkennt eine zurückgestellte Uhr. */
  loadSchool: async () => normalizeSchool(await readJson<SchoolSettings>(KEYS.school)),
  saveSchool: (s: SchoolSettings) => writeJson(KEYS.school, s),
  /** Zuletzt geladener Stundenplan (damit es auch ohne Internet weiter geht) */
  loadSchoolPlan: () => readJson<SchoolPlanCache>(KEYS.schoolPlan),
  saveSchoolPlan: (p: SchoolPlanCache) => writeJson(KEYS.schoolPlan, p),
  loadLastSeen: () => readJson<number>(KEYS.lastSeen),
  saveLastSeen: (ms: number) => writeJson(KEYS.lastSeen, ms),
  /** Nur für den Vorschau-Modus */
  async clearAll() {
    await AsyncStorage.multiRemove(Object.values(KEYS));
    await SecureStore.deleteItemAsync(PASSWORD_KEY);
    await SecureStore.deleteItemAsync(DEVICE_SECRET_KEY);
  },
};
