import type { ScreenTimeAdapter } from './types';

/**
 * Vorschau-Modus für Expo Go / Web: zeigt den kompletten Ablauf,
 * sperrt aber nichts, weil dort keine Bildschirmzeit-Schnittstelle verfügbar ist.
 */
/** Vorgabe, damit man die Vorschau ohne Eingaben durchklicken kann */
export const DEMO_CODE = '123456';

export const demoScreenTime: ScreenTimeAdapter = {
  isAvailable: () => true,
  unavailableReason: () => '',
  getPermissionSteps: async () => [
    {
      key: 'demo',
      title: 'Zugriff auf Bildschirmzeit (Vorschau)',
      description: 'In der echten App fragt hier das System nach der Erlaubnis. In der Vorschau ist sie automatisch erteilt.',
      granted: true,
    },
  ],
  requestPermission: async () => {},
  setSchoolBlocks: async () => {},
};
