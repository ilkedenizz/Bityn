import { useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  Bell,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Database,
  Download,
  ExternalLink,
  Grid3X3,
  HardDrive,
  Menu,
  Shield,
  Sliders,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { GRAPH_PALETTES } from '../domain/constants';
import { BrandMark } from '../components/layout/BrandMark';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { HeroAppPreview } from '../components/landing/HeroAppPreview';
import { ProductShowcase } from '../components/landing/ProductShowcase';

const GITHUB_REPO_URL = 'https://github.com/ilkedenizz/Bityn';

const FEATURES = [
  {
    title: 'Habit Tracking',
    description:
      'Build daily, specific weekday, or weekly-target routines with custom icons, colors, instant undo, duplicate protection, and optional in-tab reminders.',
    icon: CheckSquare,
    accent: '#39D353',
  },
  {
    title: 'Personal Contribution Graphs',
    description:
      'Every habit generates its own isolated 365-day GitHub-style heatmap in its own color scale, alongside an aggregated Activity view and year switcher.',
    icon: Grid3X3,
    accent: '#2EA043',
  },
  {
    title: 'Calendar',
    description:
      'Navigate month by month, inspect completed vs. pending habits for any date, and safely edit past logs with future-date and creation-date guards.',
    icon: CalendarDays,
    accent: '#58A6FF',
  },
  {
    title: 'Statistics',
    description:
      'Track schedule-aware current and longest streaks, 7-day and 30-day completion rates, weekday distribution, and daily/weekly/monthly consistency charts.',
    icon: BarChart3,
    accent: '#A371F7',
  },
  {
    title: 'Achievements',
    description:
      'Unlock 12 automatic local milestones — from First Commit and 7-Day Streak to Perfect Week and 100 Completions — strictly from verified history.',
    icon: Award,
    accent: '#D29922',
  },
  {
    title: 'Custom Profiles',
    description:
      'Personalize your profile with a locally compressed circular photo, custom bio, accent ring, and privacy-controlled 2× PNG shareable profile cards.',
    icon: User,
    accent: '#3FB9B0',
  },
] as const;

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Create your habits',
    description:
      'Give each habit a clear name, color, icon, and schedule — daily, chosen weekdays, or a weekly goal. Optional local reminders stay off by default.',
    icon: Sliders,
  },
  {
    step: '02',
    title: 'Log verified completions',
    description:
      'Mark habits done from the Dashboard, Habits list, or monthly Calendar. Undo mistakes in one click; future dates and duplicate records are blocked automatically.',
    icon: CheckCircle2,
  },
  {
    step: '03',
    title: 'Track & own your history',
    description:
      'Watch each habit’s independent heatmap deepen over time, review analytics and milestones, and export JSON backups, CSV files, or PNG profile cards locally.',
    icon: Download,
  },
] as const;

export function LandingPage() {
  const { state, openApp, updatePreferences } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const hasExistingData = state.habits.length > 0 || state.completions.length > 0;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Skip link for keyboard accessibility */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-[var(--green-primary)] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      {/* 1. Sticky Navbar */}
      <header className="sticky top-0 z-40 border-b border-[var(--border-muted)] bg-[var(--bg-canvas)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Logo */}
          <a
            href="#top"
            className="flex shrink-0 items-center gap-2.5 rounded-md transition-opacity hover:opacity-90"
            aria-label="BITYN Home"
          >
            <BrandMark size={28} />
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-bold tracking-widest text-[var(--text-primary)]">
                BITYN
              </span>
              <span className="hidden rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] sm:inline-block">
                v1.0
              </span>
            </div>
          </a>

          {/* Desktop Navigation */}
          <nav
            aria-label="Landing navigation"
            className="hidden items-center gap-5 whitespace-nowrap text-xs font-medium text-[var(--text-secondary)] md:flex lg:gap-7"
          >
            <a
              href="#features"
              className="transition-colors hover:text-[var(--text-primary)]"
            >
              Features
            </a>
            <a
              href="#showcase"
              className="transition-colors hover:text-[var(--text-primary)]"
            >
              Showcase
            </a>
            <a
              href="#how-it-works"
              className="transition-colors hover:text-[var(--text-primary)]"
            >
              How It Works
            </a>
            <a
              href="#about"
              className="transition-colors hover:text-[var(--text-primary)]"
            >
              About
            </a>
          </nav>

          {/* Right Controls */}
          <div className="hidden shrink-0 items-center gap-2.5 md:flex lg:gap-3">
            <ThemeToggle
              theme={state.preferences.theme}
              onChange={(nextTheme) => updatePreferences({ theme: nextTheme })}
            />
            <button
              type="button"
              onClick={() => openApp('dashboard')}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[var(--green-primary)] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[var(--green-active)]"
            >
              Get Started
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Mobile Controls */}
          <div className="flex items-center gap-2 md:hidden">
            <ThemeToggle
              theme={state.preferences.theme}
              onChange={(nextTheme) => updatePreferences({ theme: nextTheme })}
            />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open navigation menu'}
              className="rounded-md border border-[var(--border-card)] bg-[var(--bg-surface)] p-2 text-[var(--text-primary)]"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="animate-fade-slide border-t border-[var(--border-muted)] bg-[var(--bg-surface)] px-4 py-4 md:hidden">
            <nav className="flex flex-col gap-1" aria-label="Mobile landing navigation">
              {[
                { href: '#features', label: 'Features' },
                { href: '#showcase', label: 'Showcase' },
                { href: '#how-it-works', label: 'How It Works' },
                { href: '#about', label: 'About' },
                { href: '#privacy', label: 'Privacy & Storage' },
              ].map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-md px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  {link.label}
                </a>
              ))}
            </nav>
            <div className="mt-3 border-t border-[var(--border-muted)] pt-3">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openApp('dashboard');
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-md bg-[var(--green-primary)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[var(--green-active)]"
              >
                Get Started
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="main-content">
        {/* 2. Hero Section */}
        <section id="top" className="relative overflow-hidden border-b border-[var(--border-muted)]">
          {/* Subtle architectural background grid */}
          <div
            className="bityn-hero-grid pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-80"
            aria-hidden="true"
          />

          <div className="relative mx-auto max-w-6xl px-4 pt-14 pb-16 sm:px-6 sm:pt-20 sm:pb-24 lg:px-8">
            <div className="mx-auto max-w-3xl text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-card)] bg-[var(--bg-surface)] px-3 py-1 font-mono text-[11px] font-medium text-[var(--text-secondary)] shadow-xs">
                <span
                  className="h-2 w-2 rounded-full bg-[var(--green-bright)]"
                  aria-hidden="true"
                />
                Build. Improve. Track. Your Next.
              </div>

              <h1 className="mt-6 text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-[56px] lg:leading-[1.08]">
                Make daily consistency{' '}
                <span className="text-[var(--green-bright)]">visible.</span>
              </h1>

              <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                BITYN is a GitHub-inspired habit tracking workspace where every habit owns
                its own 365-day contribution graph, monthly calendar history, and schedule-aware
                analytics — running 100% locally in your browser with zero sign-up required.
              </p>

              {/* Hero CTAs */}
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => openApp('dashboard')}
                  className="inline-flex items-center gap-2 rounded-md bg-[var(--green-primary)] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--green-active)]"
                >
                  {hasExistingData ? 'Get Started — Resume Workspace' : 'Get Started'}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <a
                  href="#features"
                  className="inline-flex items-center gap-2 rounded-md border border-[var(--border-card)] bg-[var(--bg-surface)] px-5 py-3 text-sm font-medium text-[var(--text-primary)] shadow-xs transition-colors hover:border-[var(--border-card-hover)] hover:bg-[var(--bg-elevated)]"
                >
                  Explore features
                </a>
              </div>

              {/* Honest Local-First Micro Facts */}
              <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-mono text-[11px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <HardDrive className="h-3.5 w-3.5 text-[var(--green-bright)]" />
                  Stored locally in IndexedDB
                </span>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5 text-[var(--green-bright)]" />
                  No accounts or tracking
                </span>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Database className="h-3.5 w-3.5 text-[var(--green-bright)]" />
                  JSON &amp; CSV backup anytime
                </span>
              </div>
            </div>

            {/* Interactive Real-UI App Preview */}
            <div className="mt-12 sm:mt-16">
              <HeroAppPreview
                theme={state.preferences.theme}
                onLaunchApp={() => openApp('dashboard')}
              />
            </div>
          </div>
        </section>

        {/* 3. Features Section */}
        <section
          id="features"
          className="scroll-mt-16 border-b border-[var(--border-muted)] py-16 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="font-mono text-xs font-semibold tracking-wider text-[var(--green-bright)] uppercase">
                Features
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                Built like a developer tool, focused on real habits
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                Every feature in BITYN is engineered for accuracy, clarity, and daily speed —
                no fabricated metrics, no bloated social feeds, and no unnecessary setup.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <article
                    key={feature.title}
                    className="bityn-profile-card flex flex-col rounded-xl p-6"
                  >
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-lg border"
                      style={{
                        borderColor: `${feature.accent}55`,
                        backgroundColor: `${feature.accent}18`,
                        color: feature.accent,
                      }}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
                      {feature.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {feature.description}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Product Showcase Section */}
        <section
          id="showcase"
          className="scroll-mt-16 border-b border-[var(--border-muted)] py-16 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="font-mono text-xs font-semibold tracking-wider text-[var(--green-bright)] uppercase">
                Product Showcase
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                Inspect every layer of your consistency
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                Switch between views to see how BITYN connects individual habit graphs,
                monthly history editing, schedule-aware statistics, and local profile cards.
              </p>
            </div>

            <div className="mt-8">
              <ProductShowcase
                theme={state.preferences.theme}
                onLaunchSection={(section) => openApp(section)}
              />
            </div>
          </div>
        </section>

        {/* 5. How It Works Section */}
        <section
          id="how-it-works"
          className="scroll-mt-16 border-b border-[var(--border-muted)] py-16 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="font-mono text-xs font-semibold tracking-wider text-[var(--green-bright)] uppercase">
                How It Works
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                From first habit to 365-day momentum in three steps
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
              {HOW_IT_WORKS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="bityn-profile-card relative flex flex-col rounded-xl p-6"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[var(--green-bright)]">
                        STEP {item.step}
                      </span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]">
                        <Icon className="h-4 w-4" />
                      </span>
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. About & Honest Local-First Privacy Transparency */}
        <section
          id="about"
          className="scroll-mt-16 border-b border-[var(--border-muted)] py-16 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* About BITYN */}
              <div className="bityn-profile-card rounded-xl p-6 sm:p-7">
                <p className="font-mono text-xs font-semibold tracking-wider text-[var(--green-bright)] uppercase">
                  About BITYN
                </p>
                <h2 className="mt-2 text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
                  Designed for people who care about honest progress
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                  BITYN takes the unmistakable clarity of GitHub’s contribution graph and
                  applies it to personal habits. Every square represents a real completion you
                  explicitly logged — never auto-filled, never inflated.
                </p>
                <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-[var(--border-muted)] bg-[var(--bg-canvas)] p-3.5">
                    <p className="font-mono text-sm font-bold text-[var(--text-primary)]">
                      Local-First
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      Instant offline-ready speed with zero login walls.
                    </p>
                  </div>
                  <div className="rounded-lg border border-[var(--border-muted)] bg-[var(--bg-canvas)] p-3.5">
                    <p className="font-mono text-sm font-bold text-[var(--text-primary)]">
                      Portable Data
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      Export full JSON backups or Excel-ready CSVs anytime.
                    </p>
                  </div>
                </div>
              </div>

              {/* Privacy & Storage Transparency (#privacy) */}
              <div
                id="privacy"
                className="bityn-profile-card scroll-mt-20 rounded-xl p-6 sm:p-7"
              >
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-[var(--green-bright)]" />
                  <p className="font-mono text-xs font-semibold tracking-wider text-[var(--green-bright)] uppercase">
                    Privacy &amp; Data Transparency
                  </p>
                </div>
                <h3 className="mt-2 text-xl font-bold tracking-tight text-[var(--text-primary)]">
                  Your data stays strictly on this device
                </h3>
                <ul className="mt-4 space-y-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <li className="flex items-start gap-2.5">
                    <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-[var(--green-bright)]" />
                    <span>
                      <strong className="text-[var(--text-primary)]">Local IndexedDB storage:</strong>{' '}
                      All habits, completion logs, profile photos, achievements, and preferences
                      are saved locally in your browser (with a localStorage fallback) and never
                      uploaded to any external server.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Database className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
                    <span>
                      <strong className="text-[var(--text-primary)]">No cross-device cloud sync:</strong>{' '}
                      BITYN does not use cloud accounts or automatic multi-device sync. To move
                      or back up your data between browsers or devices, use the built-in{' '}
                      <strong className="text-[var(--text-primary)]">JSON Backup &amp; Restore</strong>{' '}
                      tool in Settings.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Bell className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    <span>
                      <strong className="text-[var(--text-primary)]">Browser-tab reminders:</strong>{' '}
                      Optional habit reminders run locally while a BITYN tab is open; closed-tab
                      push notifications are not active without a push server.
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 7. Final CTA Section */}
        <section className="py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="bityn-profile-card relative overflow-hidden rounded-2xl px-6 py-12 text-center sm:px-12 sm:py-16">
              <div
                className="mx-auto mb-5 inline-flex items-center gap-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2"
                aria-hidden="true"
              >
                {(() => {
                  const lvls =
                    state.preferences.theme === 'light'
                      ? GRAPH_PALETTES.github.lightLevels
                      : GRAPH_PALETTES.github.darkLevels;
                  return [lvls[0], lvls[1], lvls[2], lvls[3], lvls[4], lvls[3], lvls[4]].map(
                    (hex, idx) => (
                      <span
                        key={idx}
                        className="h-3 w-3 rounded-[2px]"
                        style={{
                          backgroundColor: hex,
                          boxShadow: 'inset 0 0 0 1px var(--cell-outline)',
                        }}
                      />
                    ),
                  );
                })()}
              </div>

              <h2 className="mx-auto max-w-xl text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl">
                Start lighting up your next 365 days.
              </h2>
              <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[var(--text-secondary)]">
                Launch BITYN directly in your browser. Create your first habit in seconds — no
                account, no credit card, and full local ownership of your data.
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => openApp('dashboard')}
                  className="inline-flex items-center gap-2 rounded-md bg-[var(--green-primary)] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--green-active)]"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </button>
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-card)] bg-[var(--bg-canvas)] px-5 py-3 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-card-hover)] hover:bg-[var(--bg-elevated)]"
                >
                  View on GitHub
                  <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 8. Footer */}
      <footer className="border-t border-[var(--border-muted)] bg-[var(--bg-surface)]">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <BrandMark size={28} />
              <div>
                <p className="font-mono text-sm font-bold tracking-wider text-[var(--text-primary)]">
                  BITYN
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Build. Improve. Track. Your Next.
                </p>
              </div>
            </div>

            <nav
              aria-label="Footer navigation"
              className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[var(--text-secondary)]"
            >
              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 transition-colors hover:text-[var(--text-primary)]"
              >
                GitHub
                <ExternalLink className="h-3 w-3 text-[var(--text-muted)]" />
              </a>
              <a
                href="#about"
                className="transition-colors hover:text-[var(--text-primary)]"
              >
                About
              </a>
              <a
                href="#privacy"
                className="transition-colors hover:text-[var(--text-primary)]"
              >
                Privacy
              </a>
              <a
                href="#features"
                className="transition-colors hover:text-[var(--text-primary)]"
              >
                Features
              </a>
              <button
                type="button"
                onClick={() => openApp('dashboard')}
                className="font-semibold text-[var(--green-bright)] hover:underline"
              >
                Open App
              </button>
            </nav>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-muted)] pt-6 text-[11px] text-[var(--text-muted)]">
            <p>
              BITYN runs locally in your browser using IndexedDB. No cloud account sync or third-party analytics.
            </p>
            <p className="font-mono">BITYN · v1.0</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
