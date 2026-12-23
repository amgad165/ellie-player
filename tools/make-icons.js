// Generates the Ellie Player icons (src/icon.png 80x80, src/largeIcon.png 130x130, store/icon-400.png)
// with no dependencies: an "E" whose middle bar is a play button. LG rejects rounded or transparent icons.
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

/** Raw rows as PNG stores them: a filter byte, then RGBA pixels. */
function pixels(size) {
  const S = 4; // supersampling for smooth edges
  const raw = Buffer.alloc(size * (size * 4 + 1));
  // play triangle = middle bar of the E
  const ax = size * 0.38, ay = size * 0.37, bx = size * 0.38, by = size * 0.63, cx = size * 0.66, cy = size * 0.5;
  // stem, top bar and bottom bar of the E
  const bars = [[0.26, 0.20, 0.38, 0.80], [0.26, 0.20, 0.74, 0.31], [0.26, 0.69, 0.74, 0.80]];
  const inBars = (x, y) => bars.some((r) => x >= r[0] * size && y >= r[1] * size && x < r[2] * size && y < r[3] * size);
  const inTri = (x, y) => {
    const d1 = (x - bx) * (ay - by) - (ax - bx) * (y - by);
    const d2 = (x - cx) * (by - cy) - (bx - cx) * (y - cy);
    const d3 = (x - ax) * (cy - ay) - (cx - ax) * (y - ay);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  };
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let tri = 0, bar = 0;
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
        const px = x + (sx + 0.5) / S, py = y + (sy + 0.5) / S;
        if (inTri(px, py)) tri++;
        else if (inBars(px, py)) bar++;
      }
      const n = S * S, t = tri / n, w = bar / n, k = 1 - t - w;
      // solid blue #2360d8 (LG rejects gradients; appinfo.json iconColor must be the same), white E, mint (#6ff0c6) play triangle
      const R = Math.round(0x23 * k + 255 * w + 0x6f * t);
      const G = Math.round(0x60 * k + 255 * w + 0xf0 * t);
      const B = Math.round(0xd8 * k + 255 * w + 0xc6 * t);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = R; raw[o + 1] = G; raw[o + 2] = B; raw[o + 3] = 255;
    }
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
fs.writeFileSync(path.join(__dirname, '..', 'pc', 'ellie.ico'), ico([16, 20, 24, 32, 48, 256]));
console.log('Wrote src/icon.png, src/largeIcon.png, store/icon-400.png and pc/ellie.ico');
