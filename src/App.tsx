import { lazy, Suspense } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { ToastContainer } from './components/ui/ToastContainer';
import { HabitModal } from './components/habits/HabitModal';
import { DashboardPage } from './pages/DashboardPage';
import { HabitsPage } from './pages/HabitsPage';
import { CalendarPage } from './pages/CalendarPage';
import { ActivityPage } from './pages/ActivityPage';
import { AchievementsPage } from './pages/AchievementsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';

const StatisticsPage = lazy(() =>
  import('./pages/StatisticsPage').then((m) => ({ default: m.StatisticsPage })),
);

const HabitDetailView = lazy(() =>
  import('./components/habits/HabitDetailView').then((m) => ({
    default: m.HabitDetailView,
  })),
);

function AppContent() {
  const {
    activeSection,
    isHydrated,
    isQuickAddOpen,
    setQuickAddOpen,
    createHabit,
    selectedHabitId,
  } = useApp();

  if (!isHydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-xs font-mono text-[var(--text-secondary)]">
        Loading BITYN workspace...
      </div>
    );
  }

  return (
    <AppShell>
      {activeSection === 'dashboard' && <DashboardPage />}
      {activeSection === 'habits' && <HabitsPage />}
      {activeSection === 'calendar' && <CalendarPage />}
      {activeSection === 'activity' && <ActivityPage />}
      {activeSection === 'statistics' && (
        <Suspense
          fallback={
            <div className="py-12 text-center font-mono text-xs text-[var(--text-secondary)]">
              Loading statistics...
            </div>
          }
        >
          <StatisticsPage />
        </Suspense>
      )}
      {activeSection === 'achievements' && <AchievementsPage />}
      {activeSection === 'profile' && <ProfilePage />}
      {activeSection === 'settings' && <SettingsPage />}

      <HabitModal
        open={isQuickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        onSubmit={(input) => createHabit(input)}
      />
      {selectedHabitId && (
        <Suspense fallback={null}>
          <HabitDetailView />
        </Suspense>
      )}
      <ToastContainer />
    </AppShell>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
