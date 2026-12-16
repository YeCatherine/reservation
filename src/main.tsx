import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import '@fontsource-variable/inter';
import './index.css';

import { mockApiEnabled } from './mock/enabled.ts';
import { registerServiceWorker } from './pwa/register.ts';

registerServiceWorker();

/**
 * Starts the mock API (when enabled) before the first render so the app's
 * initial requests are answered. The dynamic import keeps Mirage in a
 * separate chunk that builds without the mock API never load.
 */
async function bootstrap() {
  if (mockApiEnabled) {
    const { makeServer } = await import('./mock/server.ts');
    makeServer({ environment: 'development' });
  }

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

void bootstrap();
