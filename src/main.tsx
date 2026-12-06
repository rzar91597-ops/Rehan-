import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx';
import { installGlobalErrorWatchers } from './lib/selfHeal.ts';
import { installCapacitorFetchProxy } from './lib/apiBase.ts';
import './index.css';

installGlobalErrorWatchers();
installCapacitorFetchProxy();

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
