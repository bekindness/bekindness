import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const html = `<!doctype html><meta charset="utf-8"><title>Profile cards preview</title><style>body{margin:0;padding:24px;background:#ddd;font:14px system-ui;color:#222}main{max-width:1280px;margin:auto}section{padding:18px;margin:0 0 24px;border-radius:20px}section.light{background:#fff}section.dark{background:#140A0B}h2{font:18px monospace}img{display:block;width:100%;margin:12px 0;border-radius:18px}.pair{display:flex;gap:2%;align-items:start}.pair img{width:49%}@media(max-width:700px){.pair{display:block}.pair img{width:100%}}</style><main><h1>Profile cards · light and dark</h1><section class="light"><h2>Light</h2>{{LIGHT}}</section><section class="dark"><h2>Dark</h2>{{DARK}}</section></main>`;
const names = ['header','about','stack','stats','languages','streak','projects-heading','project-1','project-2','project-3','project-4','links','footer'];
const images = (mode) => names.map((name) => `<img src="/cards/${name}-${mode}.svg" alt="${name} card">`).join('');
const page = html.replace('{{LIGHT}}', images('light')).replace('{{DARK}}', images('dark'));
createServer(async (request, response) => {
  if (request.url === '/' || request.url === '/index.html') { response.writeHead(200, { 'Content-Type': 'text/html' }); response.end(page); return; }
  if (request.url.startsWith('/cards/')) { try { const file = await readFile(resolve(root, 'profile', request.url.slice(1))); response.writeHead(200, { 'Content-Type': 'image/svg+xml' }); response.end(file); } catch { response.writeHead(404); response.end('Not found'); } return; }
  response.writeHead(404); response.end('Not found');
}).listen(4173, '127.0.0.1', () => console.log('Preview: http://127.0.0.1:4173'));
