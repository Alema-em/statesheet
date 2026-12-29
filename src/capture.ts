import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page, type Route } from 'playwright';
import { prepareOutput } from './output.js';
import { Recording } from './recording.js';
import {
  assertUrlAllowed,
  isDataResourceType,
  isEventStream,
  isLocalUrl,
  recordBlocked,
  requestBlockReason,
} from './safety.js';
import { STATE_DEFINITIONS } from './states/index.js';
import { fetchRoute, redirectBridge, withRouteGuard } from './states/http.js';
import type { StateRuntime } from './states/types.js';
import {
  STATES,
  type BlockedRequest,
  type CaptureOptions,
  type CaptureReport,
  type CaptureResult,
  type CellResult,
  type StateName,
} from './types.js';
import { collectPageProbe, gotoAndWait, trackDataRequests } from './wait.js';

const VIEWPORT = { width: 1280, height: 800 };

export function screenNameFromUrl(url: string): string {
  const parsed = new URL(url);
  const trimmed = parsed.pathname.replace(/\/+$/, '');
  if (!trimmed || trimmed === '/') return 'index';
  return trimmed
    .slice(1)
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'index';
}

function uniqueScreenNames(urls: string[]): { name: string; url: string }[] {
  const used = new Map<string, number>();
  return urls.map((url) => {
    const base = screenNameFromUrl(url);
    const count = used.get(base) ?? 0;
    used.set(base, count + 1);
    return { name: count === 0 ? base : `${base}-${count + 1}`, url };
  });
}

function isMissingBrowser(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /executable doesn't exist|browserType.launch|Failed to launch/i.test(message);
}

async function launchBrowser(): Promise<Browser> {
  try {
    return await chromium.launch({ headless: true });
  } catch (error) {
    if (isMissingBrowser(error)) {
      throw new Error(
        'Chromium is missing. Install it with:\nnpx playwright install chromium',
      );
    }
    throw error;
  }
}

function attachPageGuards(page: Page, pageErrors: string[]): void {
  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
  });
  page.on('dialog', (dialog) => {
    void dialog.dismiss();
  });
  page.on('download', (download) => {
    void download.cancel();
  });
  page.on('popup', (popup) => {
    void popup.close();
  });
}

async function handleNavigation(
  route: Route,
  allowRemote: boolean,
  blocked: BlockedRequest[],
): Promise<void> {
  const request = route.request();
  const response = await fetchRoute(route, { maxRedirects: 0 });
  const status = response.status();
  const location = response.headers()['location'];
  if (status >= 300 && status < 400 && location) {
    const next = new URL(location, request.url()).href;
    if (!allowRemote && !isLocalUrl(next)) {
      recordBlocked(blocked, request.method(), next, 'redirect to remote host');
      await route.abort('blockedbyclient');
      return;
    }
    await route.fulfill({
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
      body: redirectBridge(next),
    });
    return;
  }
  await route.continue();
}

async function installRoutes(
  context: BrowserContext,
  options: CaptureOptions,
  blocked: BlockedRequest[],
  stateName: StateName,
  runtime: StateRuntime,
): Promise<void> {
  const state = STATE_DEFINITIONS[stateName];

  await context.route('**/*', async (route) => {
    await withRouteGuard(route, async () => {
      const request = route.request();
      const method = request.method();
      const url = request.url();
      const navigation = request.isNavigationRequest();
      const reason = requestBlockReason(
        method,
        url,
        options.allowPost,
        options.allowRemote,
        navigation,
      );
      if (reason) {
        recordBlocked(blocked, method, url, reason);
        await route.abort('blockedbyclient');
        return;
      }
      if (navigation) {
        if (options.allowRemote) {
          await route.continue();
          return;
        }
        await handleNavigation(route, options.allowRemote, blocked);
        return;
      }
      if (isEventStream(request.resourceType())) {
        await state.handleEventSource(route, runtime);
        return;
      }
      if (isDataResourceType(request.resourceType())) {
        await state.handleData(route, runtime);
        return;
      }
      await route.continue();
    });
  });

  await context.routeWebSocket('**/*', (ws) => {
    try {
      const url = ws.url();
      const httpUrl = url.replace(/^ws/i, 'http');
      const reason = requestBlockReason(
        'GET',
        httpUrl,
        options.allowPost,
        options.allowRemote,
        false,
      );
      if (reason) {
        recordBlocked(blocked, 'GET', url, reason);
        void ws.close();
        return;
      }
      state.handleWebSocket(ws, runtime);
    } catch {
      try {
        void ws.close();
      } catch {
        // Never throw from a WebSocket handler.
      }
    }
  });
}

async function closeContext(context: BrowserContext): Promise<void> {
  try {
    await context.unrouteAll({ behavior: 'ignoreErrors' });
  } catch {
    // Closing continues even if unroute fails.
  }
  await context.close();
}

async function captureCell(
  browser: Browser,
  screen: { name: string; url: string },
  stateName: StateName,
  shotsDir: string,
  options: CaptureOptions,
  blocked: BlockedRequest[],
  recording: Recording,
  visibleText: string,
): Promise<{ cell: CellResult; recording: Recording; visibleText: string }> {
  const state = STATE_DEFINITIONS[stateName];
  const pageErrors: string[] = [];
  const runtime: StateRuntime = {
    recording: stateName === 'normal' ? recording : recording.clone(),
    visibleText,
    changed: { count: 0 },
  };
  const imageName = `${screen.name}-${stateName}.png`;
  const imageRel = path.posix.join('shots', imageName);
  const imageAbs = path.join(shotsDir, imageName);

  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    acceptDownloads: false,
  });

  const cell: CellResult = {
    screen: screen.name,
    url: screen.url,
    state: stateName,
    image: null,
    error: null,
    pageErrors,
    changedResponses: 0,
    pageText: '',
    scrollWidth: 0,
    clientWidth: 0,
  };

  try {
    await installRoutes(context, options, blocked, stateName, runtime);
    const page = await context.newPage();
    attachPageGuards(page, pageErrors);
    const tracker = trackDataRequests(page);
    context.on('page', (extra) => {
      if (extra !== page) void extra.close();
    });

    await gotoAndWait(page, screen.url, state.wait, tracker);
    if (state.afterLoad) {
      await state.afterLoad(page, context);
      if (state.wait === 'quiet') {
        await page.waitForTimeout(300);
      }
    }

    const probe = await collectPageProbe(page);
    cell.pageText = probe.pageText;
    cell.scrollWidth = probe.scrollWidth;
    cell.clientWidth = probe.clientWidth;
    await page.screenshot({ path: imageAbs, fullPage: false });
    cell.image = imageRel;
    cell.changedResponses = runtime.changed.count;
    return {
      cell,
      recording: runtime.recording,
      visibleText: stateName === 'normal' ? probe.pageText : visibleText,
    };
  } catch (error) {
    cell.error = error instanceof Error ? error.message : String(error);
    cell.changedResponses = runtime.changed.count;
    try {
      const pages = context.pages();
      const page = pages[0];
      if (page) {
        const probe = await collectPageProbe(page);
        cell.pageText = probe.pageText;
        cell.scrollWidth = probe.scrollWidth;
        cell.clientWidth = probe.clientWidth;
        await page.screenshot({ path: imageAbs, fullPage: false });
        cell.image = imageRel;
      }
    } catch {
      // Keep the original cell error.
    }
    return { cell, recording: runtime.recording, visibleText };
  } finally {
    await closeContext(context);
  }
}

function renderSheet(screens: { name: string; url: string }[], cells: CellResult[]): string {
  const header = ['<th>screen</th>', ...STATES.map((state) => `<th>${state}</th>`)].join('');
  const rows = screens
    .map((screen) => {
      const cols = STATES.map((state) => {
        const cell = cells.find((item) => item.screen === screen.name && item.state === state);
        if (!cell?.image) {
          return `<td>${cell?.error ? escapeHtml(cell.error) : ''}</td>`;
        }
        return `<td><img src="${cell.image}" alt="${screen.name} ${state}"></td>`;
      });
      return `<tr><td>${escapeHtml(screen.name)}</td>${cols.join('')}</tr>`;
    })
    .join('\n');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>statesheet</title>
</head>
<body>
  <table>
    <thead><tr>${header}</tr></thead>
    <tbody>
${rows}
    </tbody>
  </table>
</body>
</html>
`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function toReport(
  screens: { name: string; url: string }[],
  cells: CellResult[],
  blockedRequests: BlockedRequest[],
): CaptureReport {
  const changedResponses: Record<string, number> = {};
  for (const state of STATES) {
    changedResponses[state] = cells
      .filter((cell) => cell.state === state)
      .reduce((sum, cell) => sum + cell.changedResponses, 0);
  }
  return {
    screens,
    states: [...STATES],
    cells: cells.map(({ pageText: _pageText, scrollWidth: _scrollWidth, clientWidth: _clientWidth, ...rest }) => rest),
    blockedRequests,
    changedResponses,
  };
}

export async function runCapture(options: CaptureOptions): Promise<CaptureResult> {
  if (options.urls.length === 0) {
    throw new Error('Provide at least one URL.');
  }
  for (const url of options.urls) {
    assertUrlAllowed(url, options.allowRemote);
  }

  const screens = uniqueScreenNames(options.urls);
  const shotsDir = await prepareOutput(options.outDir);
  const blockedRequests: BlockedRequest[] = [];
  const cells: CellResult[] = [];
  const browser = await launchBrowser();

  try {
    for (const screen of screens) {
      const recording = new Recording();
      let visibleText = '';
      for (const state of STATES) {
        const result = await captureCell(
          browser,
          screen,
          state,
          shotsDir,
          options,
          blockedRequests,
          recording,
          visibleText,
        );
        cells.push(result.cell);
        if (state === 'normal') {
          visibleText = result.visibleText;
        }
        const status = result.cell.error ? `error: ${result.cell.error}` : 'ok';
        options.onProgress?.(`${screen.name} ${state} ${status}`);
      }
    }
  } finally {
    await browser.close();
  }

  const report = toReport(screens, cells, blockedRequests);
  await writeFile(path.join(options.outDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  await writeFile(path.join(options.outDir, 'sheet.html'), renderSheet(screens, cells), 'utf8');
  return { report, cells, blockedRequests };
}

export function formatBlocked(blocked: BlockedRequest[]): string {
  if (blocked.length === 0) return 'Blocked requests: none';
  const lines = blocked.map((item) => `  ${item.method} ${item.url} (${item.reason})`);
  return [`Blocked requests: ${blocked.length}`, ...lines].join('\n');
}
