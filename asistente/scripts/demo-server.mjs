#!/usr/bin/env node
// Sirve tu web en http://localhost:8080 con el asistente ya añadido, para probarlo antes de subirlo.
// Uso, desde la carpeta asistente/:  npm run demo

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize, extname, sep } from 'node:path';

const siteDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..'); // raíz del repo (donde está index.html)
const PORT = Number(process.env.PORT || 8080);
const SNIPPET = '<script src="asistente/widget/ordenapp-chat.js" defer></script>';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.mp4': 'video/mp4', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(siteDir, path));
    if (!file.startsWith(siteDir + sep) && file !== siteDir) throw Object.assign(new Error(), { code: 'ENOENT' });
    let data = await readFile(file);
    if (path === '/index.html' && !data.includes('ordenapp-chat.js')) {
      data = Buffer.from(data.toString('utf8').replace('</body>', `${SNIPPET}\n</body>`));
    }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch (e) {
    res.writeHead(e.code === 'ENOENT' || e.code === 'EISDIR' ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('No encontrado');
  }
}).listen(PORT, () => console.log(`Tu web con el asistente: http://localhost:${PORT}  (Ctrl+C para parar)`));
