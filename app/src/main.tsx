import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './styles.css';
import { mustInstallFirst } from './lib/platform.ts';
import { InstallScreen } from './screens/InstallScreen.tsx';

// Works offline, and new versions install themselves.
registerSW({ immediate: true });

// Loaded only when used, so a browser tab on an iPhone never opens the database.
const App = lazy(() => import('./App.tsx'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {mustInstallFirst() ? <InstallScreen /> : <Suspense fallback={null}><App /></Suspense>}
  </StrictMode>,
);
