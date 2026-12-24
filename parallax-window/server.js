// Tiny static server. Webcam access needs a secure context, and http://localhost counts as one.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 5178;
const url = `http://localhost:${port}`;
const mounts = [
  ['/vendor/three/', path.join(here, 'node_modules/three/')],
  ['/vendor/mediapipe/', path.join(here, 'node_modules/@mediapipe/tasks-vision/')],
  ['/', path.join(here, 'public/')],
];
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json',
};

function openWindow() {
  if (process.platform !== 'win32') return;
  // Edge's app mode gives a clean window with no tabs or address bar.
  spawn('cmd', ['/c', 'start', '', 'msedge', `--app=${url}`], { stdio: 'ignore', detached: true }).unref();
}

const server = http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, url).pathname);
    if (p === '/') p = '/index.html';
    const [prefix, root] = mounts.find(([m]) => p.startsWith(m));
    const file = path.join(root, p.slice(prefix.length));
    if (!file.startsWith(root)) throw new Error('outside root');
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

const wantOpen = process.argv.includes('--open');
server.on('error', (e) => {
  if (e.code !== 'EADDRINUSE') throw e;
  console.log(`Port ${port} is already in use, so Parallax Window is probably running: ${url}`);
  if (wantOpen) openWindow();
});
server.listen(port, 'localhost', () => {
  console.log(`Parallax Window is running at ${url}  (Ctrl+C to stop)`);
  if (wantOpen) openWindow();
});
