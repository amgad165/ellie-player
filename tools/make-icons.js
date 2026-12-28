// Generates the Ellie Pro Player icons (src/icon.png 80x80, src/largeIcon.png 130x130, store/icon-400.png), store/logo.svg and pc/ellie.ico
// with no dependencies: three pink ribbons that fold into an "E", and a play button as its middle line. LG rejects rounded or transparent icons.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/* The logo ("Ribbon") on a 400 x 400 square. [x, y, corner radius] per corner. The same shapes are in src/js/look.js. */
const BACK = [0xff, 0xf0, 0xf4], PALE = [0xff, 0xb0, 0xc9], PINK = [0xff, 0x4f, 0x8b], BERRY = [0x8a, 0x15, 0x50];     // LG rejects gradients; appinfo.json iconColor must be the same as BACK
const bar = (x0, y0, x1, y1) => [[x0, y0, 29], [x1, y0, 29], [x1, y1, 29], [x0, y1, 29]];
const SPINE = bar(100, 72, 158, 328), TOP = bar(100, 72, 300, 130), BOTTOM = bar(100, 270, 300, 328);
const PLAY = [[178, 153.68, 12], [326.23, 200, 12], [178, 246.32, 12]];      // rounded: the tip is at 298

/** Corners with a radius become arcs: {line: points for drawing, svg: the same as a path}. */
function outline(c) {
  const line = []; let svg = '';
  c.forEach(([x, y, r], i) => {
    const p = c[(i + c.length - 1) % c.length], n = c[(i + 1) % c.length];
    if (!r) { line.push([x, y]); svg += (svg ? 'L' : 'M') + x + ' ' + y; return; }
    const unit = (q) => { const l = Math.hypot(q[0] - x, q[1] - y); return [(q[0] - x) / l, (q[1] - y) / l]; };
    const u = unit(p), v = unit(n), half = Math.acos(u[0] * v[0] + u[1] * v[1]) / 2, t = r / Math.tan(half), m = Math.hypot(u[0] + v[0], u[1] + v[1]), d = r / Math.sin(half);
    const from = [x + u[0] * t, y + u[1] * t], to = [x + v[0] * t, y + v[1] * t], o = [x + (u[0] + v[0]) / m * d, y + (u[1] + v[1]) / m * d];
    const a0 = Math.atan2(from[1] - o[1], from[0] - o[0]); let turn = Math.atan2(to[1] - o[1], to[0] - o[0]) - a0;
    if (turn > Math.PI) turn -= 2 * Math.PI; if (turn < -Math.PI) turn += 2 * Math.PI;
    for (let k = 0; k <= 16; k++) line.push([o[0] + r * Math.cos(a0 + turn * k / 16), o[1] + r * Math.sin(a0 + turn * k / 16)]);
    const f = (q) => q.map((z) => +z.toFixed(2)).join(' ');
    svg += `${svg ? 'L' : 'M'}${f(from)}A${r} ${r} 0 0 ${turn > 0 ? 1 : 0} ${f(to)}`;
  });
  return { line, svg: svg + 'Z' };
}
const SHAPES = [[outline(SPINE), PALE], [outline(TOP), PINK], [outline(BOTTOM), BERRY], [outline(PLAY), PINK]];       // painted in this order

/** Raw rows as PNG stores them: a filter byte, then RGBA pixels. */
function pixels(size) {
  const S = 8, raw = Buffer.alloc(size * (size * 4 + 1)), n = size * S, k = 400 / n;      // 8 x 8 samples per pixel for smooth edges
  const hit = new Uint8Array(n * n);                                                       // number of the shape on top
  SHAPES.forEach(([shape], id) => {
    for (let y = 0; y < n; y++) {
      const py = (y + 0.5) * k, xs = [], l = shape.line;
      for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; if ((p[1] > py) !== (q[1] > py)) xs.push(p[0] + (py - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); }
      xs.sort((g, h) => g - h);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.ceil(xs[i] / k - 0.5); (x + 0.5) * k < xs[i + 1]; x++) hit[y * n + x] = id + 1;
    }
  });
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const c = [0, 0, 0];
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) { const h = hit[(y * S + sy) * n + x * S + sx], rgb = h ? SHAPES[h - 1][1] : BACK; for (let i = 0; i < 3; i++) c[i] += rgb[i]; }
    const o = y * (size * 4 + 1) + 1 + x * 4;
    for (let i = 0; i < 3; i++) raw[o + i] = Math.round(c[i] / S / S);
    raw[o + 3] = 255;
  }
  return raw;
}

function icon(size) {
  const raw = pixels(size);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** Windows icon for Ellie for PC: classic bitmaps up to 48 px, PNG for 256 px. */
function ico(sizes) {
  const images = sizes.map((s) => {
    if (s > 48) return icon(s);
    const raw = pixels(s), head = Buffer.alloc(40), px = Buffer.alloc(s * s * 4);
    head.writeUInt32LE(40, 0); head.writeInt32LE(s, 4); head.writeInt32LE(s * 2, 8); head.writeUInt16LE(1, 12); head.writeUInt16LE(32, 14);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const from = y * (s * 4 + 1) + 1 + x * 4, to = (s - 1 - y) * s * 4 + x * 4;   // bottom-up, BGRA
      px[to] = raw[from + 2]; px[to + 1] = raw[from + 1]; px[to + 2] = raw[from]; px[to + 3] = 255;
    }
    return Buffer.concat([head, px, Buffer.alloc(Math.ceil(s / 32) * 4 * s)]);
  });
  const dir = Buffer.alloc(6 + 16 * sizes.length);
  dir.writeUInt16LE(1, 2); dir.writeUInt16LE(sizes.length, 4);
  let offset = dir.length;
  sizes.forEach((s, i) => {
    const o = 6 + i * 16;
    dir[o] = dir[o + 1] = s & 255; dir.writeUInt16LE(1, o + 4); dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(images[i].length, o + 8); dir.writeUInt32LE(offset, o + 12);
    offset += images[i].length;
  });
  return Buffer.concat([dir, ...images]);
}

const out = path.join(__dirname, '..', 'src');
fs.writeFileSync(path.join(out, 'icon.png'), icon(80));
fs.writeFileSync(path.join(out, 'largeIcon.png'), icon(130));
const store = path.join(__dirname, '..', 'store');
fs.mkdirSync(store, { recursive: true });
fs.writeFileSync(path.join(store, 'icon-400.png'), icon(400));
const hex = (c) => '#' + c.map((x) => x.toString(16).padStart(2, '0')).join('');
fs.writeFileSync(path.join(store, 'logo.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="${hex(BACK)}"/>${SHAPES.map(([p, c]) => `<path fill="${hex(c)}" d="${p.svg}"/>`).join('')}</svg>\n`);
fs.writeFileSync(path.join(__dirname, '..', 'pc', 'ellie.ico'), ico([16, 20, 24, 32, 48, 256]));
console.log('Wrote src/icon.png, src/largeIcon.png, store/icon-400.png, store/logo.svg and pc/ellie.ico');
