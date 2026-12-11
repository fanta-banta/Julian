import { registerRootComponent } from 'expo';

import App from './src/App';

// registerRootComponent ruft AppRegistry.registerComponent('main', () => App) auf
// und funktioniert in Expo Go wie im eigenen Build.
registerRootComponent(App);
