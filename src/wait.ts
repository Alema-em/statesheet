import type { Page, Request } from 'playwright';

const LOAD_TIMEOUT_MS = 8_000;
const LOADING_LOAD_TIMEOUT_MS = 4_000;
const QUIET_MS = 500;
const SETTLE_CAP_MS = 10_000;
const LOADING_AFTER_LOAD_MS = 2_500;
const NAVIGATION_IDLE_MS = 400;

export type DataRequestTracker = {
  pending: () => number;
};

function isDataRequest(request: Request): boolean {
  const type = request.resourceType();
  return type === 'fetch' || type === 'xhr';
}

export function trackDataRequests(page: Page): DataRequestTracker {
  let pending = 0;
  page.on('request', (request) => {
    if (isDataRequest(request)) pending += 1;
  });
  page.on('requestfinished', (request) => {
    if (isDataRequest(request)) pending = Math.max(0, pending - 1);
  });
  page.on('requestfailed', (request) => {
    if (isDataRequest(request)) pending = Math.max(0, pending - 1);
  });
  return {
    pending: () => pending,
  };
}

export async function gotoAndWait(
  page: Page,
  url: string,
  mode: 'quiet' | 'loading',
  tracker?: DataRequestTracker,
): Promise<void> {
  const timeout = mode === 'loading' ? LOADING_LOAD_TIMEOUT_MS : LOAD_TIMEOUT_MS;
  try {
    await page.goto(url, { waitUntil: 'load', timeout });
  } catch (error) {
    if (mode !== 'loading') throw error;
  }

  await waitForNavigationSettle(page);

  if (mode === 'loading') {
    await page.waitForTimeout(LOADING_AFTER_LOAD_MS);
    return;
  }

  await waitForDataAndQuiet(page, tracker);
}

async function waitForNavigationSettle(page: Page): Promise<void> {
  const start = Date.now();
  let lastChange = Date.now();
  const onNavigate = () => {
    lastChange = Date.now();
  };
  page.on('framenavigated', onNavigate);
  try {
    while (Date.now() - start < SETTLE_CAP_MS) {
      if (Date.now() - lastChange >= NAVIGATION_IDLE_MS) return;
      await page.waitForTimeout(50);
    }
  } finally {
    page.off('framenavigated', onNavigate);
  }
}

async function waitForDataAndQuiet(page: Page, tracker?: DataRequestTracker): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < SETTLE_CAP_MS) {
    const remaining = SETTLE_CAP_MS - (Date.now() - start);
    if (tracker && tracker.pending() > 0) {
      await page.waitForTimeout(50);
      continue;
    }
    await waitForDomQuiet(page, Math.min(QUIET_MS, remaining), remaining);
    if (!tracker || tracker.pending() === 0) return;
  }
}

export async function waitForDomQuiet(
  page: Page,
  quietMs = QUIET_MS,
  capMs = SETTLE_CAP_MS,
): Promise<void> {
  await page.evaluate(
    ({ quietMs: quiet, capMs: cap }) => {
      return new Promise<void>((resolve) => {
        let quietTimer: number | undefined;
        const finish = () => {
          observer.disconnect();
          if (quietTimer !== undefined) window.clearTimeout(quietTimer);
          window.clearTimeout(capTimer);
          resolve();
        };
        const observer = new MutationObserver(() => {
          if (quietTimer !== undefined) window.clearTimeout(quietTimer);
          quietTimer = window.setTimeout(finish, quiet);
        });
        observer.observe(document.documentElement, {
          subtree: true,
          childList: true,
          attributes: true,
          characterData: true,
        });
        quietTimer = window.setTimeout(finish, quiet);
        const capTimer = window.setTimeout(finish, cap);
      });
    },
    { quietMs, capMs },
  );
}

export async function collectPageProbe(page: Page): Promise<{
  pageText: string;
  scrollWidth: number;
  clientWidth: number;
}> {
  return page.evaluate(() => {
    const root = document.documentElement;
    return {
      pageText: document.body?.innerText ?? '',
      scrollWidth: Math.max(root.scrollWidth, document.body?.scrollWidth ?? 0),
      clientWidth: root.clientWidth,
    };
  });
}
