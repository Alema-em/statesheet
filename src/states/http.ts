import type { APIResponse, Route } from 'playwright';
import { rewriteLocalhostFetch } from '../localhost.js';
import { filterHeaders, requestBodyOf, type Recording } from '../recording.js';
import type { RecordedResponse } from '../types.js';

export const FETCH_TIMEOUT_MS = 10_000;

export async function abortRoute(route: Route): Promise<void> {
  try {
    await route.abort('failed');
  } catch {
    // The context may already be closing.
  }
}

export async function fetchRoute(
  route: Route,
  options?: { timeout?: number; maxRedirects?: number },
): Promise<APIResponse> {
  const request = route.request();
  const rewritten = rewriteLocalhostFetch(request.url(), request.headers());
  return route.fetch({
    url: rewritten.url,
    headers: rewritten.headers,
    timeout: options?.timeout ?? FETCH_TIMEOUT_MS,
    ...(options?.maxRedirects !== undefined ? { maxRedirects: options.maxRedirects } : {}),
  });
}

export async function readLiveResponse(route: Route): Promise<RecordedResponse> {
  const request = route.request();
  const response = await fetchRoute(route);
  const body = await response.body();
  return {
    method: request.method(),
    url: request.url(),
    requestBody: requestBodyOf(request.postDataBuffer()),
    status: response.status(),
    headers: response.headers(),
    body,
  };
}

export async function recordedOrLive(route: Route, recording: Recording): Promise<RecordedResponse> {
  const request = route.request();
  const recorded = recording.take(
    request.method(),
    request.url(),
    requestBodyOf(request.postDataBuffer()),
  );
  if (recorded) return recorded;
  return readLiveResponse(route);
}

export async function fulfillRecorded(
  route: Route,
  recorded: RecordedResponse,
  override?: { status?: number; body?: Buffer | string; contentType?: string },
): Promise<void> {
  const headers = filterHeaders(recorded.headers);
  if (override?.contentType) {
    headers['content-type'] = override.contentType;
  }
  await route.fulfill({
    status: override?.status ?? recorded.status,
    headers,
    body: override?.body ?? recorded.body,
  });
}

export async function hangForever(): Promise<void> {
  await new Promise(() => {
    // Leave the request unanswered.
  });
}

export async function withRouteGuard(route: Route, work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch {
    await abortRoute(route);
  }
}

export function redirectBridge(nextUrl: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><script>location.replace(${JSON.stringify(nextUrl)})</script></head><body></body></html>`;
}
