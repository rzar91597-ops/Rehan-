import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx';
import { installGlobalErrorWatchers } from './lib/selfHeal.ts';
import { installCapacitorFetchProxy } from './lib/apiBase.ts';
import './index.css';

installGlobalErrorWatchers();
installCapacitorFetchProxy();

if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      for (const registration of registrations) {
        const scriptUrl =
          registration.active?.scriptURL ||
          registration.waiting?.scriptURL ||
          registration.installing?.scriptURL ||
          '';
        if (scriptUrl.includes('dev-sw.js')) {
          registration.unregister().catch(() => {});
        }
      }
    })
    .catch(() => {});
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/offline-sw.js', { scope: '/' }).catch(() => {});
  });
} else if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
