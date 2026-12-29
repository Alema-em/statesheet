import type { BlockedRequest } from './types.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function hostnameOf(url: string): string {
  return new URL(url).hostname.toLowerCase().replace(/^\[|\]$/g, '');
}

export function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0:0:0:0:0:0:0:1' ||
    host.endsWith('.localhost')
  );
}

export function isLocalUrl(url: string): boolean {
  try {
    return isLocalHostname(hostnameOf(url));
  } catch {
    return false;
  }
}

export function assertUrlAllowed(url: string, allowRemote: boolean): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`Invalid URL: ${url}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Refusing to open ${url}: only http and https are allowed`);
  }
  if (!allowRemote && !isLocalUrl(url)) {
    throw new Error(
      `Refusing to open ${url}: only localhost, 127.0.0.1, [::1] and *.localhost are allowed. Pass --allow-remote to override.`,
    );
  }
}

export function isSafeMethod(method: string): boolean {
  return SAFE_METHODS.has(method.toUpperCase());
}

export function globToRegExp(glob: string): RegExp {
  let out = '^';
  for (let i = 0; i < glob.length; i += 1) {
    const ch = glob[i];
    if (ch === '*') {
      out += '.*';
    } else if (ch === '?') {
      out += '.';
    } else if (ch && '\\^$+.|()[]{}'.includes(ch)) {
      out += `\\${ch}`;
    } else {
      out += ch;
    }
  }
  out += '$';
  return new RegExp(out);
}

export function matchesAnyGlob(url: string, globs: string[]): boolean {
  return globs.some((glob) => globToRegExp(glob).test(url));
}

export function isWriteAllowed(method: string, url: string, allowPost: string[]): boolean {
  if (isSafeMethod(method)) return true;
  return matchesAnyGlob(url, allowPost);
}

export function requestBlockReason(
  method: string,
  url: string,
  allowPost: string[],
  allowRemote: boolean,
  isNavigation = false,
): string | null {
  if (isNavigation && !allowRemote && !isLocalUrl(url)) {
    return 'remote host';
  }
  if (!isWriteAllowed(method, url, allowPost)) {
    return `blocked ${method.toUpperCase()}`;
  }
  return null;
}

export function recordBlocked(
  blocked: BlockedRequest[],
  method: string,
  url: string,
  reason: string,
): void {
  blocked.push({ method: method.toUpperCase(), url, reason });
}

export function isDataResourceType(resourceType: string): boolean {
  return resourceType === 'fetch' || resourceType === 'xhr';
}

export function isEventStream(resourceType: string): boolean {
  return resourceType === 'eventsource';
}

export const OUTPUT_GITIGNORE = '*\n';
export const OUTPUT_MARKER = '.statesheet-output';
