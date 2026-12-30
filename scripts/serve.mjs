// 本地预览 dist/，只监听 127.0.0.1
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const port = +(process.env.PORT || 4391), root = join(process.cwd(), 'dist');
const type = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };
createServer(async (q, r) => {
  let p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (/[\\/]$/.test(p)) p += 'index.html';
  const file = join(root, p); const send = (c, b, t) => { r.writeHead(c, { 'Content-Type': t }); r.end(b); };
  try { if (!file.startsWith(root)) throw 0; send(200, await readFile(file), type[extname(file)] || 'application/octet-stream'); }
  catch { send(404, await readFile(join(root, '404.html')).catch(() => 'not found'), type['.html']); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/`));
