import type { NavSection } from '../domain/types';

export type AppView = 'landing' | 'app';

export interface ParsedRoute {
  view: AppView;
  section: NavSection;
}

const VALID_SECTIONS = new Set<NavSection>([
  'dashboard',
  'habits',
  'calendar',
  'activity',
  'statistics',
  'achievements',
  'profile',
  'settings',
]);

function normalizeSection(slug: string | undefined): NavSection {
  if (!slug) return 'dashboard';
  const clean = slug.toLowerCase() as NavSection;
  return VALID_SECTIONS.has(clean) ? clean : 'dashboard';
}

/**
 * Parses either clean pathname URLs (`/`, `/app`, `/app/calendar`)
 * or hash-fallback URLs (`#/app`, `#/app/profile`) into a structured route.
 */
export function parseRoute(pathname: string, hash: string = ''): ParsedRoute {
  const normalizedPath = pathname.replace(/\/+$/, '') || '/';

  if (normalizedPath === '/app' || normalizedPath.startsWith('/app/')) {
    const rest = normalizedPath.slice('/app'.length).replace(/^\/+/, '');
    const firstSegment = rest.split('/')[0];
    return {
      view: 'app',
      section: normalizeSection(firstSegment),
    };
  }

  // Optional hash fallback for static hosting without SPA path rewrites
  const normalizedHash = hash.replace(/^#/, '').replace(/\/+$/, '');
  if (normalizedHash === '/app' || normalizedHash.startsWith('/app/')) {
    const rest = normalizedHash.slice('/app'.length).replace(/^\/+/, '');
    const firstSegment = rest.split('/')[0];
    return {
      view: 'app',
      section: normalizeSection(firstSegment),
    };
  }

  return {
    view: 'landing',
    section: 'dashboard',
  };
}

/**
 * Builds the canonical clean pathname for an in-app section.
 */
export function buildAppPath(section: NavSection = 'dashboard'): string {
  return section === 'dashboard' ? '/app' : `/app/${section}`;
}

export function getLandingPath(): string {
  return '/';
}
