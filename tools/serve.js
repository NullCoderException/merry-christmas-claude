// A tiny static server, because browsers will not load modules from file://
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), port = +process.env.PORT || 4173;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
http.createServer(async (req, res) => {
  const p = path.normalize(path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!p.startsWith(root)) { res.writeHead(403).end(); return; }
  try {
    const f = p === root || p === root + path.sep ? path.join(root, 'index.html') : p;
    res.writeHead(200, { 'content-type': (types[path.extname(f)] || 'application/octet-stream') + '; charset=utf-8' }).end(await readFile(f));
  } catch { res.writeHead(404).end('Not here.'); }
}).listen(port, '127.0.0.1', () => console.log(`The island is at http://localhost:${port}`));
