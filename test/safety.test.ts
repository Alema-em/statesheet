import { describe, expect, it } from 'vitest';
import { runCapture } from '../src/capture.js';
import { assertUrlAllowed, isLocalUrl, requestBlockReason } from '../src/safety.js';

describe('safety', () => {
  it('treats localhost addresses as local', () => {
    expect(isLocalUrl('http://localhost:4100/')).toBe(true);
    expect(isLocalUrl('http://127.0.0.1:4100/')).toBe(true);
    expect(isLocalUrl('http://[::1]:4100/')).toBe(true);
    expect(isLocalUrl('http://app.localhost:4100/')).toBe(true);
    expect(isLocalUrl('https://example.com/')).toBe(false);
  });

  it('refuses a remote URL unless --allow-remote is set', async () => {
    expect(() => assertUrlAllowed('https://example.com/', false)).toThrow(/Refusing to open/);
    await expect(
      runCapture({
        urls: ['https://example.com/'],
        outDir: '.statesheet-remote-test',
        allowPost: [],
        allowRemote: false,
      }),
    ).rejects.toThrow(/Refusing to open/);
  });

  it('blocks writes unless the URL matches --allow-post', () => {
    expect(requestBlockReason('POST', 'http://localhost:4100/api/products/view', [], false)).toBe(
      'blocked POST',
    );
    expect(
      requestBlockReason(
        'POST',
        'http://localhost:4100/api/products/view',
        ['http://localhost:4100/api/*'],
        false,
      ),
    ).toBeNull();
    expect(requestBlockReason('GET', 'http://localhost:4100/api/home', [], false)).toBeNull();
    expect(requestBlockReason('GET', 'https://cdn.example.com/app.js', [], false)).toBeNull();
    expect(
      requestBlockReason('GET', 'https://cdn.example.com/frame', [], false, true),
    ).toBe('remote host');
    expect(requestBlockReason('POST', 'https://cdn.example.com/collect', [], false)).toBe(
      'blocked POST',
    );
  });
});
