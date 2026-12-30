import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runCapture } from '../src/capture.js';
import type { CellResult } from '../src/types.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const BASE = 'http://127.0.0.1:4100';
const SCREENS = ['/', '/products', '/orders', '/team'];
const STATES = ['normal', 'loading', 'empty', 'server-error', 'offline', 'long-text'];

let server: ChildProcess | undefined;
let cells: CellResult[] = [];
let outDir = '';

function cell(screen: string, state: string): CellResult {
  const found = cells.find((item) => item.screen === screen && item.state === state);
  if (!found) throw new Error(`Missing cell ${screen} ${state}`);
  return found;
}

async function waitForServer(): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < 10_000) {
    try {
      const response = await fetch(`${BASE}/`);
      if (response.ok) return;
    } catch {
      // Still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Test app did not start on port 4100');
}

beforeAll(async () => {
  server = spawn(process.execPath, [path.join(ROOT, 'test-app', 'server.mjs')], {
    cwd: ROOT,
    stdio: 'pipe',
  });
  await waitForServer();
  outDir = await mkdtemp(path.join(os.tmpdir(), 'statesheet-'));
  const result = await runCapture({
    urls: SCREENS.map((screen) => `${BASE}${screen === '/' ? '/' : screen}`),
    outDir,
    allowPost: [],
    allowRemote: false,
  });
  cells = result.cells;
});

afterAll(() => {
  server?.kill();
});

describe('capture run', () => {
  it('never lets the test app receive a write', async () => {
    const response = await fetch(`${BASE}/__writes`);
    const body = (await response.json()) as { writes: number };
    expect(body.writes).toBe(0);
  });

  it('writes six images per screen', async () => {
    const names = ['index', 'products', 'orders', 'team'];
    for (const screen of names) {
      for (const state of STATES) {
        const image = path.join(outDir, 'shots', `${screen}-${state}.png`);
        expect(existsSync(image), image).toBe(true);
      }
    }
    expect(cells).toHaveLength(24);
  });

  it('shows the control page loading, empty, error and offline messages', () => {
    expect(cell('index', 'loading').pageText).toContain('Loading items');
    expect(cell('index', 'empty').pageText).toContain('No items yet');
    expect(cell('index', 'server-error').pageText).toContain('Could not load items');
    expect(cell('index', 'offline').pageText).toContain('You are offline');
  });

  it('shows the planted bugs in their states', () => {
    const productsError = cell('products', 'server-error');
    expect(productsError.pageText).not.toContain('Oak stool');
    expect(productsError.pageText).not.toContain('Linen curtain');

    expect(cell('orders', 'server-error').pageText).toContain('Loading orders');
    expect(cell('orders', 'offline').pageText).toContain('Loading orders');
    expect(cell('orders', 'empty').pageText).not.toContain('Order 1042');
    expect(cell('orders', 'empty').pageText).not.toContain('No orders');

    const teamLong = cell('team', 'long-text');
    expect(teamLong.scrollWidth).toBeGreaterThan(teamLong.clientWidth);
  });

  it('writes a self-contained sheet and a report', async () => {
    const sheet = await readFile(path.join(outDir, 'sheet.html'), 'utf8');
    expect(sheet).toContain('<table>');
    expect(sheet).toContain('data:image/png;base64,');
    expect(sheet).not.toContain('src="shots/');
    expect(sheet).not.toMatch(/\s(?:href|src)="https?:/i);
    const report = JSON.parse(await readFile(path.join(outDir, 'report.json'), 'utf8')) as {
      screens: unknown[];
      cells: unknown[];
    };
    expect(report.screens).toHaveLength(4);
    expect(report.cells).toHaveLength(24);
  });
});
