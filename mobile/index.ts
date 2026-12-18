import './src/taskNotificationActions';
import { createElement } from 'react';
import { registerRootComponent } from 'expo';

function Root() {
  // Headless notification tasks need their handlers, not the navigation, fonts, or screens.
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Load the UI only when React mounts it.
  const App = require('./App').default as typeof import('./App').default;
  return createElement(App);
}

registerRootComponent(Root);
