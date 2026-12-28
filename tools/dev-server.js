// Development server for testing the app in a desktop browser.
//   node tools/dev-server.js   ->  http://localhost:5180
// Serves src/ and offers GET /proxy?url=... so the browser can reach IPTV servers
// that don't send CORS headers. Not used on the TV and not part of the packaged app.
'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 5180;
const ROOT = path.join(__dirname, '..', 'src');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.m3u': 'audio/x-mpegurl; charset=utf-8' };

function proxy(target, res, redirects) {
  let u;
  try { u = new URL(target); } catch (e) { res.writeHead(400); return res.end('bad url'); }
  if (!/^https?:$/.test(u.protocol)) { res.writeHead(400); return res.end('bad protocol'); }
  const lib = u.protocol === 'https:' ? https : http;
  const req = lib.get(u, { headers: { 'User-Agent': 'IPTVPlayer-dev' }, timeout: 30000 }, (up) => {
    if (up.statusCode >= 300 && up.statusCode < 400 && up.headers.location && redirects < 5) {
      up.resume();
      return proxy(new URL(up.headers.location, u).toString(), res, redirects + 1);
    }
    res.writeHead(up.statusCode, { 'Content-Type': up.headers['content-type'] || 'application/octet-stream' });
    up.pipe(res);
  });
  req.on('timeout', () => req.destroy(new Error('timeout')));
  req.on('error', (e) => { if (!res.headersSent) res.writeHead(502); res.end(String(e.message)); });
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/proxy') return proxy(url.searchParams.get('url') || '', res, 0);
  if (url.pathname === '/test.m3u') {
    res.writeHead(200, { 'Content-Type': TYPES['.m3u'] });
    return fs.createReadStream(path.join(__dirname, 'test-playlist.m3u')).pipe(res);
  }
  let file = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(buf);
  });
}).listen(PORT, () => console.log('Ellie Pro Player dev server: http://localhost:' + PORT + '  (test playlist: http://localhost:' + PORT + '/test.m3u)'));
