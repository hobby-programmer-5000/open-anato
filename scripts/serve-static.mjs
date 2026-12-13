// Zero-dependency static HTTP server for viewing the pre-built docs/ HTML bundle locally.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', 'docs');
const basePort = Number(process.env.PORT || 4173);
const mountPrefix = (process.env.MOUNT_PREFIX || '').replace(/\/+$/, '');
const noOpen = process.argv.includes('--no-open');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
};

if (!fs.existsSync(path.join(rootDir, 'index.html'))) {
  console.error('[OpenAnato] docs/index.html not found. Run `npm run build:pages` first.');
  process.exit(1);
}

// True when p is root itself or a path below it (a plain prefix test would also
// accept a sibling folder such as "docs-old" for root "docs").
const inside = (root, p) => p === root || p.startsWith(root + path.sep);

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (mountPrefix) {
    if (pathname === mountPrefix) {
      res.writeHead(301, { Location: `${mountPrefix}/` });
      res.end();
      return;
    }
    if (!pathname.startsWith(`${mountPrefix}/`)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`Not Found. Open ${mountPrefix}/`);
      return;
    }
    pathname = pathname.slice(mountPrefix.length);
  }

  if (pathname === '/' || pathname === '') pathname = '/index.html';

  const safePath = path.normalize(path.join(rootDir, pathname));
  if (!inside(rootDir, safePath)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  let target = safePath;
  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
    target = path.join(target, 'index.html');
  }

  if (!fs.existsSync(target)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(target).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  fs.createReadStream(target).pipe(res);
});

function openBrowser(url) {
  if (noOpen) return;
  const cmd =
    process.platform === 'win32'
      ? `start "" "${url}"`
      : process.platform === 'darwin'
      ? `open "${url}"`
      : `xdg-open "${url}"`;
  exec(cmd);
}

function listenWithFallback(port) {
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      listenWithFallback(port + 1);
    } else {
      console.error(err);
      process.exit(1);
    }
  });
  server.listen(port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${port}${mountPrefix ? `${mountPrefix}/` : '/'}`;
    console.log(`\n  OpenAnato Static HTML Server running at: ${url}`);
    console.log(`  Serving pre-built folder: ${rootDir}`);
    console.log('  Press Ctrl+C to stop.\n');
    openBrowser(url);
  });
}

listenWithFallback(basePort);
