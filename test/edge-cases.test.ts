import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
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

async function listen(handler: Handler, host = '127.0.0.1'): Promise<{ server: Server; url: string; port: number }> {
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
  return mkdtemp(path.join(os.tmpdir(), 'statesheet-fix-'));
}

describe('edge cases', () => {
  it('keeps running when a page polls a slow endpoint', async () => {
    const app = await listen((req, res) => {
      if (req.url === '/api/slow') {
        setTimeout(() => {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ ok: true, n: Date.now() }));
        }, 400);
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(
        html(`<p id="status">polling</p>
<script>
setInterval(() => { fetch('/api/slow').then((r) => r.json()); }, 200);
</script>`),
      );
    });

    const result = await runCapture({
      urls: [`${app.url}/`],
      outDir: await tempOut(),
      allowPost: [],
      allowRemote: false,
    });
    expect(result.cells).toHaveLength(6);
    expect(result.cells.every((cell) => cell.error === null)).toBe(true);
  });

  it('captures EventSource pages without timing out', async () => {
    const app = await listen((req, res) => {
      if (req.url === '/events') {
        res.writeHead(200, {
          'content-type': 'text/event-stream',
          'cache-control': 'no-cache',
          connection: 'keep-alive',
        });
        res.write('data: hello\n\n');
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(
        html(`<p id="status">waiting</p>
<script>
const source = new EventSource('/events');
source.onmessage = (event) => {
  document.getElementById('status').textContent = 'stream ' + event.data;
};
source.onerror = () => {
  if (document.getElementById('status').textContent === 'waiting') {
    document.getElementById('status').textContent = 'stream failed';
  }
};
</script>`),
      );
    });

    const result = await runCapture({
      urls: [`${app.url}/`],
      outDir: await tempOut(),
      allowPost: [],
      allowRemote: false,
    });
    expect(result.cells.every((cell) => cell.error === null)).toBe(true);
    const normal = result.cells.find((cell) => cell.state === 'normal');
    expect(normal?.pageText).toContain('stream hello');
  });

  it('keeps binary response bytes unchanged', async () => {
    const bytes = Buffer.from([0, 255, 128, 1, 2, 3]);
    const app = await listen((req, res) => {
      if (req.url === '/api/bin') {
        res.writeHead(200, { 'content-type': 'application/octet-stream' });
        res.end(bytes);
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(
        html(`<p id="status">loading</p>
<script>
fetch('/api/bin')
  .then((response) => response.arrayBuffer())
  .then((buffer) => {
    document.getElementById('status').textContent = Array.from(new Uint8Array(buffer)).join(',');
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
    expect(normal?.pageText).toContain('0,255,128,1,2,3');
  });

  it('loads remote GET assets while still blocking writes', async () => {
    let remoteWrites = 0;
    const remote = await listen((req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
        remoteWrites += 1;
        res.writeHead(204);
        res.end();
        return;
      }
      res.writeHead(200, {
        'content-type': 'application/javascript; charset=utf-8',
        'access-control-allow-origin': '*',
      });
      res.end('document.getElementById("cdn").textContent = "cdn loaded";');
    }, '127.0.0.2');

    const app = await listen((req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(
        html(`<p id="cdn">cdn missing</p>
<script src="${remote.url}/asset.js"></script>
<script>
fetch('${remote.url}/collect', { method: 'POST', body: 'nope' }).catch(() => {});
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
    expect(normal?.pageText).toContain('cdn loaded');
    expect(remoteWrites).toBe(0);
  });

  it('refuses a redirect to a non-local host without requesting it', async () => {
    let hits = 0;
    const remote = await listen((_req, res) => {
      hits += 1;
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html('<p>remote</p>'));
    }, '127.0.0.2');

    const app = await listen((_req, res) => {
      res.writeHead(302, { location: `${remote.url}/` });
      res.end();
    });

    const result = await runCapture({
      urls: [`${app.url}/`],
      outDir: await tempOut(),
      allowPost: [],
      allowRemote: false,
    });
    expect(hits).toBe(0);
    expect(result.cells.every((cell) => cell.pageText.includes('remote') === false)).toBe(true);
  });

  it('refuses --out . and leaves the project .gitignore alone', async () => {
    const gitignorePath = path.resolve('.gitignore');
    const before = await readFile(gitignorePath, 'utf8');
    await expect(
      runCapture({
        urls: ['http://127.0.0.1:9/'],
        outDir: '.',
        allowPost: [],
        allowRemote: false,
      }),
    ).rejects.toThrow(/current folder/);
    expect(await readFile(gitignorePath, 'utf8')).toBe(before);
  });

  it('refuses a non-empty output folder that statesheet did not make', async () => {
    const outDir = await tempOut();
    await writeFile(path.join(outDir, 'notes.txt'), 'keep me', 'utf8');
    await writeFile(path.join(outDir, '.gitignore'), 'node_modules\n', 'utf8');
    await expect(
      runCapture({
        urls: ['http://127.0.0.1:9/'],
        outDir,
        allowPost: [],
        allowRemote: false,
      }),
    ).rejects.toThrow(/not empty/);
    expect(await readFile(path.join(outDir, '.gitignore'), 'utf8')).toBe('node_modules\n');
  });

  it('records allowed POSTs separately by request body', async () => {
    const app = await listen((req, res) => {
      if (req.method === 'POST' && req.url === '/api/echo') {
        const chunks: Buffer[] = [];
        req.on('data', (chunk) => chunks.push(chunk as Buffer));
        req.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8');
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ echo: body }));
        });
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(
        html(`<p id="status">waiting</p>
<script>
Promise.all([
  fetch('/api/echo', { method: 'POST', body: 'alpha' }).then((r) => r.json()),
  fetch('/api/echo', { method: 'POST', body: 'beta' }).then((r) => r.json()),
]).then((rows) => {
  document.getElementById('status').textContent = rows.map((row) => row.echo).join(',');
});
</script>`),
      );
    });

    const result = await runCapture({
      urls: [`${app.url}/`],
      outDir: await tempOut(),
      allowPost: [`${app.url}/api/echo`],
      allowRemote: false,
    });
    const normal = result.cells.find((cell) => cell.state === 'normal');
    const empty = result.cells.find((cell) => cell.state === 'empty');
    expect(normal?.pageText).toMatch(/alpha,beta|beta,alpha/);
    expect(empty?.pageText).toMatch(/alpha,beta|beta,alpha/);
  });
});
