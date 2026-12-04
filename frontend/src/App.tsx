import { Soundscape } from './ui/Soundscape';
import { Suspense, lazy } from 'react';
import { AdminLogsPage } from './admin/AdminLogsPage';
import { CompanionProvider } from './companion/CompanionContext';
import { GameProvider } from './game/GameContext';
import { useHashRoute } from './lib/useHashRoute';
import { CopilotPage } from './pages/CopilotPage';
import { HomePage } from './pages/HomePage';
import { ErrorBoundary } from './ui/ErrorBoundary';

// Babylon.js is heavy: only download it when the player enters the museum.
const MuseumPage = lazy(() => import('./pages/MuseumPage').then((m) => ({ default: m.MuseumPage })));

export function App() {
  const route = useHashRoute();
  return (
    <GameProvider>
      <CompanionProvider>
        <a href="#main" className="skip-link" onClick={(e) => {
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}>
          Aller au contenu
        </a>
        <ErrorBoundary name={route} key={route}>
          {route === 'museum' ? (
            <Suspense fallback={<p className="loading" role="status">Chargement du musée…</p>}>
              <MuseumPage />
            </Suspense>
          ) : route === 'copilot' ? <CopilotPage /> : route === 'admin' ? <AdminLogsPage /> : <HomePage />}
        </ErrorBoundary>
        <ErrorBoundary name="companion">
          <Soundscape />
        </ErrorBoundary>
      </CompanionProvider>
    </GameProvider>
  );
}
