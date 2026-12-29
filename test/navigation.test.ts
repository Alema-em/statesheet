import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runCapture } from '../src/capture.js';

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        }),
    ),
  );
});

async function listen(
  handler: Handler,
  host = '127.0.0.1',
): Promise<{ server: Server; url: string; port: number }> {
  const server = createServer(handler);
  servers.push(server);
  await new Promise<void>((resolve) => {
    server.listen(0, host, () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Server did not bind a port');
  }
  return { server, port: address.port, url: `http://${host}:${address.port}` };
}

function html(body: string): string {
  return `<!DOCTYPE html><html><body>${body}</body></html>`;
}

async function tempOut(): Promise<string> {
  return mkdtemp(path.join(os.tmpdir(), 'statesheet-navigation-'));
}

describe('redirects, slow data and localhost', () => {
  it('blocks a browser-only redirect and still follows a local redirect', async () => {
    let hits = 0;
    const remote = await listen((_req, res) => {
      hits += 1;
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html('<p>remote landing</p>'));
    }, '127.0.0.2');

    const gated = await listen((req, res) => {
      const accept = req.headers.accept ?? '';
      if (accept.includes('text/html')) {
        res.writeHead(302, { location: `${remote.url}/` });
        res.end();
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html('<p>node fetch page</p>'));
    });

    const gatedResult = await runCapture({
      urls: [`${gated.url}/`],
      outDir: await tempOut(),
      allowPost: [],
      allowRemote: false,
    });
    expect(hits).toBe(0);
    expect(gatedResult.cells.every((cell) => !cell.pageText.includes('remote landing'))).toBe(true);

    const local = await listen((req, res) => {
      if (req.url === '/final') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(html('<p>final local page</p>'));
        return;
      }
      res.writeHead(302, { location: '/final' });
      res.end();
    });

    const localResult = await runCapture({
      urls: [`${local.url}/`],
      outDir: await tempOut(),
      allowPost: [],
      allowRemote: false,
    });
    expect(localResult.cells.every((cell) => cell.error === null)).toBe(true);
    expect(localResult.cells.every((cell) => cell.pageText.includes('final local page'))).toBe(true);
  });

  it('waits for a slow API before capturing the normal state', async () => {
    const app = await listen((req, res) => {
      if (req.url === '/api/item') {
        setTimeout(() => {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ name: 'Harbor lamp' }));
        }, 1500);
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(
        html(`<p id="status">Loading</p>
<script>
fetch('/api/item')
  .then((response) => response.json())
  .then((data) => {
    document.getElementById('status').textContent = data.name;
  });
</script>`),
      );
    });

    const result = await runCapture({
      urls: [`${app.url}/`],
      outDir: await tempOut(),
      allowPost: [],
      allowRemote: false,
    });
    const normal = result.cells.find((cell) => cell.state === 'normal');
    const longText = result.cells.find((cell) => cell.state === 'long-text');
    expect(normal?.pageText).toContain('Harbor lamp');
    expect(normal?.pageText).not.toContain('Loading');
    expect(longText?.pageText).toContain('SupercalifragilisticexpialidociousUnbrokenOverflowToken');
  });

  it('captures a *.localhost page in all six states', async () => {
    const app = await listen((req, res) => {
      if (req.url === '/api/item') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ name: 'Local alias' }));
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(
        html(`<p id="status">Loading</p>
<script>
fetch('/api/item')
  .then((response) => response.json())
  .then((data) => {
    document.getElementById('status').textContent = data.name;
  });
</script>`),
      );
    });

    const result = await runCapture({
      urls: [`http://app.localhost:${app.port}/`],
      outDir: await tempOut(),
      allowPost: [],
      allowRemote: false,
    });
    expect(result.cells).toHaveLength(6);
    expect(result.cells.every((cell) => cell.error === null)).toBe(true);
    const normal = result.cells.find((cell) => cell.state === 'normal');
    expect(normal?.pageText).toContain('Local alias');
  });
});
