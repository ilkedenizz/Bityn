import { describe, expect, it } from 'vitest';
import { buildAppPath, getLandingPath, parseRoute } from '../utils/routing';

describe('landing page and app routing', () => {
  it('resolves root path and unknown non-app paths to the landing page', () => {
    expect(parseRoute('/')).toEqual({ view: 'landing', section: 'dashboard' });
    expect(parseRoute('', '')).toEqual({ view: 'landing', section: 'dashboard' });
    expect(parseRoute('/index.html')).toEqual({ view: 'landing', section: 'dashboard' });
    expect(getLandingPath()).toBe('/');
  });

  it('resolves /app and all valid app section paths accurately', () => {
    expect(parseRoute('/app')).toEqual({ view: 'app', section: 'dashboard' });
    expect(parseRoute('/app/')).toEqual({ view: 'app', section: 'dashboard' });
    expect(parseRoute('/app/habits')).toEqual({ view: 'app', section: 'habits' });
    expect(parseRoute('/app/calendar')).toEqual({ view: 'app', section: 'calendar' });
    expect(parseRoute('/app/activity')).toEqual({ view: 'app', section: 'activity' });
    expect(parseRoute('/app/statistics')).toEqual({ view: 'app', section: 'statistics' });
    expect(parseRoute('/app/achievements')).toEqual({ view: 'app', section: 'achievements' });
    expect(parseRoute('/app/profile')).toEqual({ view: 'app', section: 'profile' });
    expect(parseRoute('/app/settings')).toEqual({ view: 'app', section: 'settings' });
    expect(parseRoute('/app/unknown-tab')).toEqual({ view: 'app', section: 'dashboard' });
  });

  it('supports hash fallback URLs and builds canonical app paths', () => {
    expect(parseRoute('/', '#/app')).toEqual({ view: 'app', section: 'dashboard' });
    expect(parseRoute('/', '#/app/profile')).toEqual({ view: 'app', section: 'profile' });
    expect(buildAppPath('dashboard')).toBe('/app');
    expect(buildAppPath('profile')).toBe('/app/profile');
    expect(buildAppPath('calendar')).toBe('/app/calendar');
  });
});
