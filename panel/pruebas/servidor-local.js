#!/usr/bin/env node
// Servidor local que imita el enrutado de Vercel: /api/* al handler, y lo
// demás desde build/web. Sirve para probar y para las capturas con sesión.
const http = require('http');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const WEB = path.join(RAIZ, 'build', 'web');
const PUERTO = Number(process.env.PUERTO || 4321);

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
};

const api = require(path.join(RAIZ, 'api', 'index.js'));

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (url.pathname.startsWith('/api/') || url.pathname === '/api') {
    try {
      return await api(req, res);
    } catch (e) {
      console.error('api:', e);
      res.statusCode = 500;
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify({ error: 'Algo se atoró.' }));
    }
  }

  // archivo estático
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const archivo = path.join(WEB, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
  if (fs.existsSync(archivo) && fs.statSync(archivo).isFile()) {
    const ext = path.extname(archivo).toLowerCase();
    res.statusCode = 200;
    res.setHeader('content-type', TIPOS[ext] || 'application/octet-stream');
    if (ext === '.js' && path.basename(archivo) === 'sw-app.js') {
      res.setHeader('Service-Worker-Allowed', '/');
    }
    return fs.createReadStream(archivo).pipe(res);
  }

  // lo demás, al index (igual que el rewrite de Vercel)
  const indice = path.join(WEB, 'index.html');
  if (fs.existsSync(indice)) {
    res.statusCode = 200;
    res.setHeader('content-type', 'text/html; charset=utf-8');
    return fs.createReadStream(indice).pipe(res);
  }
  res.statusCode = 404;
  res.end('no hay build/web: corre flutter build web');
});

servidor.listen(PUERTO, '127.0.0.1', () => {
  console.log(`panel-maestro local en http://127.0.0.1:${PUERTO}`);
});
