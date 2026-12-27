// Serves dist/ the way GitHub Pages does: extensionless URLs such as
// /work resolve to work.html. python -m http.server cannot, so
// every navigation link 404s there. Usage: node tools/preview-server.mjs [port]
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const port = Number(process.argv[2]) || 4321;
const types = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.otf': 'font/otf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.avif': 'image/avif',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8'
};

createServer(async (request, response) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  } catch {
    // A malformed escape such as /%E0%A4%A throws; left unhandled inside this
    // async handler it would terminate the whole server.
    response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Bad request');
    return;
  }
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  let file = normalize(join(root, relative));
  if (file !== root && !file.startsWith(root + sep)) {
    response.writeHead(403).end();
    return;
  }
  try {
    const info = await stat(file);
    if (info.isDirectory()) file = join(file, 'index.html');
  } catch {
    if (!extname(file)) file += '.html';
  }
  try {
    const info = await stat(file);
    const type = types[extname(file).toLowerCase()] || 'application/octet-stream';
    let range;
    if (type === 'video/mp4') {
      // Browsers seek by requesting a single byte range, including an open end or a suffix.
      response.setHeader('Accept-Ranges', 'bytes');
      const match = request.method === 'GET' && !request.headers['if-range'] &&
        /^bytes=(\d*)-(\d*)$/i.exec(request.headers.range || '');
      if (match && (match[1] || match[2])) {
        const start = match[1] ? Number(match[1]) : Math.max(0, info.size - Number(match[2]));
        const end = match[1] && match[2] ? Math.min(Number(match[2]), info.size - 1) : info.size - 1;
        if (start > end) {
          response.writeHead(416, { 'Content-Range': `bytes */${info.size}`, 'Content-Length': 0 }).end();
          return;
        }
        range = { start, end };
        response.setHeader('Content-Range', `bytes ${start}-${end}/${info.size}`);
      }
    }
    response.writeHead(range ? 206 : 200, {
      'Content-Type': type,
      'Content-Length': range ? range.end - range.start + 1 : info.size
    });
    if (request.method === 'HEAD') return response.end();
    const stream = createReadStream(file, range);
    response.on('close', () => stream.destroy());
    stream.on('error', () => response.destroy()).pipe(response);
  } catch {
    const notFound = join(root, '404.html');
    response.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    createReadStream(notFound).on('error', () => response.end('Not found')).pipe(response);
  }
}).listen(port, '127.0.0.1', () => console.log(`Previewing dist/ at http://localhost:${port}/`));
