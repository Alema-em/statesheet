export function rewriteLocalhostFetch(
  url: string,
  headers: Record<string, string>,
): { url: string; headers: Record<string, string> } {
  const parsed = new URL(url);
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (hostname !== 'localhost' && hostname.endsWith('.localhost')) {
    const originalHost = parsed.host;
    parsed.hostname = '127.0.0.1';
    return {
      url: parsed.href,
      headers: { ...headers, host: originalHost },
    };
  }
  return { url, headers };
}
