import type { RecordedResponse } from './types.js';

export function requestBodyOf(body: string | Buffer | null | undefined): Buffer {
  if (!body) return Buffer.alloc(0);
  return Buffer.isBuffer(body) ? body : Buffer.from(body);
}

function keyFor(method: string, url: string, requestBody: Buffer): string {
  return `${method.toUpperCase()} ${url} ${requestBody.toString('base64')}`;
}

export class Recording {
  private readonly queues = new Map<string, RecordedResponse[]>();

  add(response: RecordedResponse): void {
    const key = keyFor(response.method, response.url, response.requestBody);
    const list = this.queues.get(key) ?? [];
    list.push(response);
    this.queues.set(key, list);
  }

  take(method: string, url: string, requestBody: Buffer): RecordedResponse | undefined {
    const list = this.queues.get(keyFor(method, url, requestBody));
    if (!list || list.length === 0) return undefined;
    return list.shift();
  }

  clone(): Recording {
    const copy = new Recording();
    for (const [key, list] of this.queues) {
      copy.queues.set(
        key,
        list.map((item) => ({
          ...item,
          headers: { ...item.headers },
          requestBody: Buffer.from(item.requestBody),
          body: Buffer.from(item.body),
        })),
      );
    }
    return copy;
  }
}

export function filterHeaders(headers: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    const lower = name.toLowerCase();
    if (lower === 'content-encoding' || lower === 'content-length' || lower === 'transfer-encoding') {
      continue;
    }
    out[name] = value;
  }
  return out;
}
