import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  acquireScrollLock,
  getActiveScrollLockCount,
  releaseScrollLock,
  resetScrollLocksForTest,
} from '../hooks/useModalAccessibility';

function createMockDoc(initialHtmlOverflow = '', initialBodyOverflow = '') {
  return {
    documentElement: { style: { overflow: initialHtmlOverflow } },
    body: { style: { overflow: initialBodyOverflow } },
  } as unknown as Pick<Document, 'documentElement' | 'body'>;
}

describe('Viewport & modal scroll architecture', () => {
  beforeEach(() => {
    resetScrollLocksForTest();
  });

  it('uses reference-counted scroll lock so nested modals never leave page scroll stuck hidden', () => {
    const doc = createMockDoc('', '');

    // 1. Open HabitDetailView
    acquireScrollLock(doc);
    expect(getActiveScrollLockCount()).toBe(1);
    expect(doc.documentElement.style.overflow).toBe('hidden');
    expect(doc.body.style.overflow).toBe('hidden');

    // 2. Open HabitModal on top of HabitDetailView
    acquireScrollLock(doc);
    expect(getActiveScrollLockCount()).toBe(2);
    expect(doc.documentElement.style.overflow).toBe('hidden');
    expect(doc.body.style.overflow).toBe('hidden');

    // 3. Close HabitModal -> lock stays active while HabitDetailView is still open
    releaseScrollLock(doc);
    expect(getActiveScrollLockCount()).toBe(1);
    expect(doc.documentElement.style.overflow).toBe('hidden');
    expect(doc.body.style.overflow).toBe('hidden');

    // 4. Close HabitDetailView -> original scroll state fully restored
    releaseScrollLock(doc);
    expect(getActiveScrollLockCount()).toBe(0);
    expect(doc.documentElement.style.overflow).toBe('');
    expect(doc.body.style.overflow).toBe('');

    // 5. Extra release is a safe no-op
    releaseScrollLock(doc);
    expect(getActiveScrollLockCount()).toBe(0);
    expect(doc.documentElement.style.overflow).toBe('');
    expect(doc.body.style.overflow).toBe('');
  });

  it('prevents CSS regression that turns body into a nested scroll container blocking wheel chaining', () => {
    const cssPath = path.resolve(process.cwd(), 'src/index.css');
    const css = fs.readFileSync(cssPath, 'utf8');

    // Must NOT put overflow-x: hidden or overscroll-behavior-y: none on html/body
    expect(css).not.toMatch(/html,\s*body\s*\{[^}]*overflow-x:\s*hidden/s);
    expect(css).not.toMatch(/html,\s*body\s*\{[^}]*overscroll-behavior-y:\s*none/s);
    expect(css).not.toMatch(/body\s*\{[^}]*overflow-x:\s*hidden/s);
    expect(css).not.toMatch(/body\s*\{[^}]*overscroll-behavior-y:\s*none/s);

    // Must use overflow-x: clip so horizontal clipping never promotes body into a vertical scroller
    expect(css).toMatch(/html\s*\{[^}]*overflow-x:\s*clip/s);
    expect(css).toMatch(/body\s*\{[^}]*overflow-x:\s*clip/s);
    expect(css).toMatch(/body\s*\{[^}]*overflow-y:\s*visible/s);
  });
});
