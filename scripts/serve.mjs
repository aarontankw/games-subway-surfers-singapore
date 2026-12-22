// Serves dist/ locally with the headers from vercel.json:  npm start
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = path.join(root, 'dist'), port = +process.env.PORT || 3000;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const rules = JSON.parse(await readFile(path.join(root, 'vercel.json'), 'utf8')).headers.map(r => [new RegExp('^' + r.source + '$'), r.headers]);

createServer(async (req, res) => {
  let url = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (url === '/') url = '/index.html';
  const file = path.join(dist, path.normalize(url));
  try {
    if (!file.startsWith(dist + path.sep)) throw 0;
    const body = await readFile(file); res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    for (const [re, hs] of rules) if (re.test(url)) for (const h of hs) res.setHeader(h.key, h.value);
    res.end(body);
  } catch { res.statusCode = 404; res.end('Not found'); }
}).listen(port, () => console.log(`Siam Ah! is at http://localhost:${port}`));
