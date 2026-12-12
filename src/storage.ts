import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeSchool, PendingSchool, SchoolBlock, SchoolSettings } from './logic/school';

const KEYS = {
  setupDone: 'keinezeit:setupDone:v2',
  intro: 'keinezeit:intro:v2',
  lastSeen: 'keinezeit:lastSeen:v1',
  school: 'keinezeit:school:v1',
  schoolPlan: 'keinezeit:schoolPlan:v1',
  pending: 'keinezeit:schoolPending:v1',
};

export type SchoolPlanCache = {
  fetchedAt: number;
  blocks: SchoolBlock[];
  /** Anzahl Stunden / davon ausgefallen (nur zur Anzeige) */
  lessons: number;
  cancelled: number;
  error?: string;
  triedAt?: number;
};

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
  loadIntroSeen: async () => (await AsyncStorage.getItem(KEYS.intro)) === '1',
  saveIntroSeen: () => AsyncStorage.setItem(KEYS.intro, '1'),
  loadSchool: async () => normalizeSchool(await readJson<SchoolSettings>(KEYS.school)),
  saveSchool: (s: SchoolSettings) => writeJson(KEYS.school, s),
  /** Geänderte Einstellungen, die erst nach Ablauf der folgenden Woche gelten */
  loadPendingSchool: async () => {
    const p = await readJson<PendingSchool>(KEYS.pending);
    return p ? { ...p, school: normalizeSchool(p.school) } : null;
  },
  savePendingSchool: (p: PendingSchool) => writeJson(KEYS.pending, p),
  clearPendingSchool: () => AsyncStorage.removeItem(KEYS.pending),
  /** Zuletzt geladener Stundenplan (damit es auch ohne Internet weiter geht) */
  loadSchoolPlan: () => readJson<SchoolPlanCache>(KEYS.schoolPlan),
  saveSchoolPlan: (p: SchoolPlanCache) => writeJson(KEYS.schoolPlan, p),
  /** Späteste Uhrzeit, die die App je gesehen hat (ms). Erkennt eine zurückgestellte Uhr. */
  loadLastSeen: () => readJson<number>(KEYS.lastSeen),
  saveLastSeen: (ms: number) => writeJson(KEYS.lastSeen, ms),
  /** Nur für den Vorschau-Modus */
  async clearAll() {
    await AsyncStorage.multiRemove(Object.values(KEYS));
  },
};
