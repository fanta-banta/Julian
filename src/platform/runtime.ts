import { demoScreenTime } from './demo';
import { screenTime } from './screenTime';
import type { ScreenTimeAdapter } from './types';

export type Runtime = {
  demo: boolean;
  adapter: ScreenTimeAdapter;
};

export function getRuntime(demo: boolean): Runtime {
  return demo ? { demo, adapter: demoScreenTime } : { demo, adapter: screenTime };
}
