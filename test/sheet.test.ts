import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderSheetHtml } from '../src/sheet/render.js';
import type { CellResult, StateName } from '../src/types.js';

const STATES: StateName[] = ['normal', 'loading', 'empty', 'server-error', 'offline', 'long-text'];

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function cell(screen: string, url: string, state: StateName, extra?: Partial<CellResult>): CellResult {
  return {
    screen,
    url,
    state,
    image: `shots/${screen}-${state}.png`,
    error: null,
    pageErrors: [],
    changedResponses: 0,
    pageText: '',
    scrollWidth: 1280,
    clientWidth: 1280,
    ...extra,
  };
}

async function writeShots(outDir: string, screens: string[]): Promise<void> {
  const shots = path.join(outDir, 'shots');
  await writeFile(path.join(outDir, '.keep'), '');
  const { mkdir } = await import('node:fs/promises');
  await mkdir(shots, { recursive: true });
  for (const screen of screens) {
    for (const state of STATES) {
      await writeFile(path.join(shots, `${screen}-${state}.png`), PNG);
    }
  }
}

describe('sheet', () => {
  it('writes one self-contained file with no external links', async () => {
    const outDir = await mkdtemp(path.join(os.tmpdir(), 'statesheet-sheet-'));
    await writeShots(outDir, ['index']);
    const html = await renderSheetHtml({
      outDir,
      screens: [{ name: 'index', url: 'http://localhost:8080/' }],
      cells: STATES.map((state) => cell('index', 'http://localhost:8080/', state)),
      blocked: [],
      date: new Date('2026-12-29T12:00:00Z'),
    });
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('data:image/png;base64,');
    expect(html).toContain('data:font/woff2;base64,');
    expect(html).not.toMatch(/\s(?:href|src)="https?:/i);
    expect(html).not.toContain('src="shots/');
    expect(html).not.toContain('url(http');
  });

  it('renders one row per screen with six images', async () => {
    const outDir = await mkdtemp(path.join(os.tmpdir(), 'statesheet-sheet-'));
    const screens = [
      { name: 'index', url: 'http://localhost:8080/' },
      { name: 'orders', url: 'http://localhost:8080/orders' },
    ];
    await writeShots(
      outDir,
      screens.map((screen) => screen.name),
    );
    const html = await renderSheetHtml({
      outDir,
      screens,
      cells: screens.flatMap((screen) => STATES.map((state) => cell(screen.name, screen.url, state))),
      blocked: [],
    });
    expect(html).toContain('>/</span>');
    expect(html).toContain('>/orders</span>');
    expect(html.match(/<tr>/g)?.length).toBeGreaterThanOrEqual(2);
    expect(html.match(/class="shot"/g)).toHaveLength(12);
    expect(html).toContain('2 screens, 5 states');
  });

  it('shows a failed capture in the frame', async () => {
    const outDir = await mkdtemp(path.join(os.tmpdir(), 'statesheet-sheet-'));
    await writeShots(outDir, ['index']);
    const cells = STATES.map((state) =>
      cell('index', 'http://localhost:8080/', state, state === 'offline' ? { image: null, error: 'Navigation timed out' } : {}),
    );
    const html = await renderSheetHtml({
      outDir,
      screens: [{ name: 'index', url: 'http://localhost:8080/' }],
      cells,
      blocked: [],
    });
    expect(html).toContain('Navigation timed out');
    expect(html).toContain('class="fail"');
  });

  it('escapes page text', async () => {
    const outDir = await mkdtemp(path.join(os.tmpdir(), 'statesheet-sheet-'));
    await writeShots(outDir, ['index']);
    const html = await renderSheetHtml({
      outDir,
      screens: [{ name: 'index', url: 'http://localhost:8080/orders&more' }],
      cells: STATES.map((state) =>
        cell('index', 'http://localhost:8080/orders&more', state, {
          error: state === 'loading' ? '<img src=x onerror=alert(1)>' : null,
          image: state === 'loading' ? null : `shots/index-${state}.png`,
        }),
      ),
      blocked: [{ method: 'POST', url: 'http://localhost:8080/<write>', reason: 'blocked POST' }],
    });
    expect(html).toContain('/orders&amp;more');
    expect(html).not.toContain('<img src=x onerror=alert(1)>');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('&lt;write&gt;');
    expect(html).toContain('1 time');
  });

  it('shows each blocked request once with a count', async () => {
    const outDir = await mkdtemp(path.join(os.tmpdir(), 'statesheet-sheet-'));
    await writeShots(outDir, ['index']);
    const html = await renderSheetHtml({
      outDir,
      screens: [{ name: 'index', url: 'http://localhost:8080/' }],
      cells: STATES.map((state) => cell('index', 'http://localhost:8080/', state)),
      blocked: [
        { method: 'POST', url: 'http://localhost:8080/api/view', reason: 'blocked POST' },
        { method: 'POST', url: 'http://localhost:8080/api/view', reason: 'blocked POST' },
        { method: 'POST', url: 'http://localhost:8080/api/view', reason: 'blocked POST' },
        { method: 'POST', url: 'http://localhost:8080/api/other', reason: 'blocked POST' },
      ],
    });
    expect(html).toContain('POST http://localhost:8080/api/view 3 times');
    expect(html).toContain('POST http://localhost:8080/api/other 1 time');
    expect(html.match(/api\/view/g)).toHaveLength(1);
  });
});
