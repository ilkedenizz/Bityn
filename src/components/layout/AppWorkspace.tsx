import { lazy, Suspense } from 'react';
import { AlertTriangle, Download, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AppShell } from './AppShell';
import { ToastContainer } from '../ui/ToastContainer';
import { StorageRecoveryView } from '../ui/StorageRecoveryView';
import { HabitModal } from '../habits/HabitModal';
import { DashboardPage } from '../../pages/DashboardPage';
import { HabitsPage } from '../../pages/HabitsPage';
import { CalendarPage } from '../../pages/CalendarPage';
import { ActivityPage } from '../../pages/ActivityPage';
import { AchievementsPage } from '../../pages/AchievementsPage';
import { ProfilePage } from '../../pages/ProfilePage';
import { SettingsPage } from '../../pages/SettingsPage';

const StatisticsPage = lazy(() =>
  import('../../pages/StatisticsPage').then((m) => ({ default: m.StatisticsPage })),
);

const HabitDetailView = lazy(() =>
  import('../habits/HabitDetailView').then((m) => ({
    default: m.HabitDetailView,
  })),
);

export function AppWorkspace() {
  const {
    activeSection,
    isHydrated,
    storageRecovery,
    storageNotice,
    dismissStorageNotice,
    exportDataJson,
    markBackupExported,
    todayKey,
    pushToast,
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

  if (storageRecovery) {
    return (
      <>
        <StorageRecoveryView />
        <ToastContainer />
      </>
    );
  }

  const handleEmergencyExport = () => {
    const json = exportDataJson();
    const fileName = `bityn-backup-${todayKey}.json`;
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    markBackupExported();
    pushToast({
      title: 'Backup exported',
      description: `Saved ${fileName}`,
      variant: 'success',
    });
  };

  return (
    <AppShell>
      {storageNotice && (
        <div
          role="alert"
          className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
            storageNotice.severity === 'error'
              ? 'border-[var(--danger)]/50 bg-[var(--danger-bg)] text-[var(--danger)]'
              : 'border-[var(--warning)]/45 bg-[var(--warning)]/10 text-[var(--text-primary)]'
          }`}
        >
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <AlertTriangle
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                storageNotice.severity === 'error'
                  ? 'text-[var(--danger)]'
                  : 'text-[var(--warning)]'
              }`}
            />
            <span className="leading-relaxed">{storageNotice.message}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleEmergencyExport}
              className="bityn-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium"
            >
              <Download className="h-3 w-3" />
              Export backup
            </button>
            <button
              type="button"
              onClick={dismissStorageNotice}
              aria-label="Dismiss storage warning"
              className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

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
