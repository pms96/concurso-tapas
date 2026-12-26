// Servidor local que imita a Vercel: sirve public/ y las funciones de api/.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.PORT) || 3000;
const root = join(import.meta.dirname, 'public');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const routes = { '/api': await import('./api/index.js'), '/api/google': await import('./api/google.js') };

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const route = routes[url.pathname];
    if (route) {
      const chunks = [];
      for await (const x of req) chunks.push(x);
      const r = await (route[req.method] || (() => new Response(null, { status: 405 })))(new Request(url, {
        method: req.method, headers: Object.entries(req.headers).flatMap(([k, v]) => [].concat(v).map(x => [k, x])),
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      }));
      const headers = Object.fromEntries(r.headers);
      const cookies = r.headers.getSetCookie();
      if (cookies.length) headers['set-cookie'] = cookies;
      res.writeHead(r.status, headers).end(Buffer.from(await r.arrayBuffer()));
      return;
    }
    const file = join(root, normalize(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(root)) throw new Error();
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' }).end(data);
  } catch {
    res.writeHead(404).end('No existe');
  }
}).listen(PORT, () => console.log(`Concurso de tapas en http://localhost:${PORT}`));
