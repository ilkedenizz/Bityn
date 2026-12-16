import { lazy, Suspense } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { LandingPage } from './pages/LandingPage';

const AppWorkspace = lazy(() =>
  import('./components/layout/AppWorkspace').then((m) => ({
    default: m.AppWorkspace,
  })),
);

function AppContent() {
  const { activeView } = useApp();

  if (activeView === 'landing') {
    return <LandingPage />;
  }

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-xs font-mono text-[var(--text-secondary)]">
          Loading BITYN workspace...
        </div>
      }
    >
      <AppWorkspace />
    </Suspense>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
