import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStoreNative from 'expo-secure-store';
import { Platform } from 'react-native';
import type { AttemptState } from './logic/parentCode';
import { normalizeSchool, SchoolBlock, SchoolSettings } from './logic/school';

const KEYS = {
  setupDone: 'keinezeit:setupDone:v2',
  attempts: 'keinezeit:attempts:v1',
  intro: 'keinezeit:intro:v2',
  lastSeen: 'keinezeit:lastSeen:v1',
  school: 'keinezeit:school:v1',
  schoolPlan: 'keinezeit:schoolPlan:v1',
};
/** Eltern-Code liegt im sicheren Speicher (Keychain / Keystore) */
const PASSWORD_KEY = 'keinezeit.parentPassword';

export type SchoolPlanCache = {
  fetchedAt: number;
  blocks: SchoolBlock[];
  /** Anzahl Stunden / davon ausgefallen (nur zur Anzeige) */
  lessons: number;
  cancelled: number;
  error?: string;
  triedAt?: number;
};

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
  loadSetupDone: async () => (await AsyncStorage.getItem(KEYS.setupDone)) === '1',
  saveSetupDone: () => AsyncStorage.setItem(KEYS.setupDone, '1'),
  loadAttempts: () => readJson<AttemptState>(KEYS.attempts),
  saveAttempts: (a: AttemptState) => writeJson(KEYS.attempts, a),
  loadIntroSeen: async () => (await AsyncStorage.getItem(KEYS.intro)) === '1',
  saveIntroSeen: () => AsyncStorage.setItem(KEYS.intro, '1'),
  loadParentPassword: () => SecureStore.getItemAsync(PASSWORD_KEY),
  saveParentPassword: (pw: string) => SecureStore.setItemAsync(PASSWORD_KEY, pw),
  loadSchool: async () => normalizeSchool(await readJson<SchoolSettings>(KEYS.school)),
  saveSchool: (s: SchoolSettings) => writeJson(KEYS.school, s),
  /** Zuletzt geladener Stundenplan (damit es auch ohne Internet weiter geht) */
  loadSchoolPlan: () => readJson<SchoolPlanCache>(KEYS.schoolPlan),
  saveSchoolPlan: (p: SchoolPlanCache) => writeJson(KEYS.schoolPlan, p),
  /** Späteste Uhrzeit, die die App je gesehen hat (ms). Erkennt eine zurückgestellte Uhr. */
  loadLastSeen: () => readJson<number>(KEYS.lastSeen),
  saveLastSeen: (ms: number) => writeJson(KEYS.lastSeen, ms),
  /** Nur für den Vorschau-Modus */
  async clearAll() {
    await AsyncStorage.multiRemove(Object.values(KEYS));
    await SecureStore.deleteItemAsync(PASSWORD_KEY);
  },
};
