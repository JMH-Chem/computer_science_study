// Static server for dist/ under /computer_science_study/ (Node built-ins only).
// Usage: node tests/e2e/serve.mjs [port=4600]
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = join(ROOT, 'dist');
export const BASE = '/computer_science_study';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.cube': 'text/plain; charset=utf-8',
  '.xyz': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.py': 'text/plain; charset=utf-8',
};

async function fileFor(pathname) {
  if (pathname !== BASE && !pathname.startsWith(BASE + '/')) return null;
  let rel;
  try {
    rel = decodeURIComponent(pathname.slice(BASE.length));
  } catch {
    return null;
  }
  const target = normalize(join(DIST, rel));
  if (target !== DIST && !target.startsWith(DIST + sep)) return null;
  try {
    const s = await stat(target);
    if (s.isDirectory()) {
      const idx = join(target, 'index.html');
      return (await stat(idx)).isFile() ? idx : null;
    }
    return s.isFile() ? target : null;
  } catch {
    return null;
  }
}

/** Start the server; resolves to { server, port, url, close }. Port 0 picks a free port. */
export function startServer(port = 4600) {
  const server = http.createServer(async (req, res) => {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost');
    if (pathname === BASE) {
      res.writeHead(301, { Location: BASE + '/' }).end();
      return;
    }
    const file = await fileFor(pathname);
    if (file) {
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'Content-Length': body.length });
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    }
    let body = Buffer.from('404 Not Found');
    let type = 'text/plain; charset=utf-8';
    try {
      body = await readFile(join(DIST, '404.html'));
      type = TYPES['.html'];
    } catch {
      /* no 404.html */
    }
    res.writeHead(404, { 'Content-Type': type, 'Content-Length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
  return new Promise((resolvePromise, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const actual = server.address().port;
      resolvePromise({
        server,
        port: actual,
        url: `http://localhost:${actual}${BASE}/`,
        close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }),
      });
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const port = Number(process.argv[2] ?? 4600);
  const s = await startServer(port);
  console.log(`serving dist/ at ${s.url}`);
}
