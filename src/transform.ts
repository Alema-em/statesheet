const SKIP_KEYS = new Set(['id', 'currency', 'locale']);
const SKIP_KEY_SUFFIXES = ['status', 'type', 'level', 'kind'];

const CURSOR_KEYS = new Set([
  'next',
  'nextcursor',
  'next_cursor',
  'cursor',
  'nextpage',
  'next_page',
  'pagetoken',
  'page_token',
  'continuation',
  'continuationtoken',
  'continuation_token',
  'endcursor',
  'end_cursor',
  'after',
]);

const HAS_MORE_KEYS = new Set([
  'hasmore',
  'has_more',
  'hasnext',
  'has_next',
  'hasnextpage',
  'has_next_page',
  'more',
  'nextpageavailable',
  'next_page_available',
]);

export const LONG_WORD = 'SupercalifragilisticexpialidociousUnbrokenOverflowToken';

const LONG_PHRASE =
  'of the Northern Assembly Hall, filed under the midnight ledger, with notes from the late review';

export function isNumericString(value: string): boolean {
  return /^-?\d+(\.\d+)?$/.test(value.trim());
}

export function isDateString(value: string): boolean {
  const text = value.trim();
  if (/^\d{4}-\d{2}-\d{2}(?:[tT ][\d:.+-Z]*)?$/.test(text)) return true;
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(text)) return true;
  return false;
}

export function isUrlString(value: string): boolean {
  return /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(value.trim()) || /^https?:\/\//i.test(value.trim());
}

export function stretchText(value: string): string {
  const stretched = value.includes(LONG_WORD)
    ? value
    : `${value} ${LONG_PHRASE} ${LONG_WORD}`;
  if (stretched.length >= 120) return stretched;
  return `${stretched} and the remaining correspondence from the harbour office`;
}

function keyName(key: string | undefined): string {
  return (key ?? '').toLowerCase();
}

function shouldSkipKey(key: string | undefined): boolean {
  const name = keyName(key);
  if (!name) return false;
  if (SKIP_KEYS.has(name)) return true;
  return SKIP_KEY_SUFFIXES.some((suffix) => name === suffix || name.endsWith(suffix));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function appearsInVisibleText(value: string, visibleText: string): boolean {
  if (value.length < 3) return false;
  const pattern = new RegExp(
    `(^|[^\\p{L}\\p{N}_])${escapeRegExp(value)}($|[^\\p{L}\\p{N}_])`,
    'iu',
  );
  return pattern.test(visibleText);
}

export function emptyJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return [];
  }
  if (value && typeof value === 'object') {
    const input = value as Record<string, unknown>;
    const emptiedList = Object.values(input).some((entry) => Array.isArray(entry));
    const output: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(input)) {
      if (Array.isArray(entry)) {
        output[key] = [];
      } else if (emptiedList && CURSOR_KEYS.has(key.toLowerCase())) {
        output[key] = null;
      } else if (emptiedList && HAS_MORE_KEYS.has(key.toLowerCase())) {
        output[key] = false;
      } else {
        output[key] = emptyJson(entry);
      }
    }
    return output;
  }
  return value;
}

export function stretchJson(value: unknown, visibleText: string, key?: string): unknown {
  if (typeof value === 'number' || typeof value === 'boolean' || value === null) {
    return value;
  }
  if (typeof value === 'string') {
    if (shouldSkipKey(key)) return value;
    if (isNumericString(value) || isDateString(value) || isUrlString(value)) return value;
    if (!appearsInVisibleText(value, visibleText)) return value;
    return stretchText(value);
  }
  if (Array.isArray(value)) {
    return value.map((entry) => stretchJson(entry, visibleText, key));
  }
  if (value && typeof value === 'object') {
    const input = value as Record<string, unknown>;
    const output: Record<string, unknown> = {};
    for (const [childKey, entry] of Object.entries(input)) {
      output[childKey] = stretchJson(entry, visibleText, childKey);
    }
    return output;
  }
  return value;
}

export function parseJsonBody(body: string): unknown | undefined {
  const trimmed = body.trim();
  if (!trimmed) return undefined;
  if (!(trimmed.startsWith('{') || trimmed.startsWith('['))) return undefined;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return undefined;
  }
}

export function transformJsonBody(
  body: Buffer,
  transform: (value: unknown) => unknown,
): { body: Buffer; changed: boolean } {
  const text = body.toString('utf8');
  const parsed = parseJsonBody(text);
  if (parsed === undefined) {
    return { body, changed: false };
  }
  const next = transform(parsed);
  const encoded = JSON.stringify(next);
  return {
    body: Buffer.from(encoded, 'utf8'),
    changed: encoded !== JSON.stringify(parsed),
  };
}

export function stretchMessage(message: string, visibleText: string): string {
  const parsed = parseJsonBody(message);
  if (parsed !== undefined) {
    return JSON.stringify(stretchJson(parsed, visibleText));
  }
  if (
    appearsInVisibleText(message, visibleText) &&
    !isNumericString(message) &&
    !isDateString(message) &&
    !isUrlString(message)
  ) {
    return stretchText(message);
  }
  return message;
}
