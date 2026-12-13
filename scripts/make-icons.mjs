// Writes the app icons (a dumbbell on a dark tile) as PNGs, using only Node built-ins.
// Run: node scripts/make-icons.mjs

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BG = [16, 18, 21];
const FG = [255, 106, 61];
const HI = [255, 160, 130];

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

// Rounded rectangle test in unit coordinates.
const inRound = (x, y, x0, y0, x1, y1, r) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};

function pixel(u, v) {
  // Shapes kept inside the central 70% so the icon survives maskable cropping.
  const shapes = [
    [0.22, 0.47, 0.78, 0.53, 0.02], // bar
    [0.25, 0.32, 0.33, 0.68, 0.03], // inner plates
    [0.67, 0.32, 0.75, 0.68, 0.03],
    [0.17, 0.38, 0.24, 0.62, 0.025], // outer plates
    [0.76, 0.38, 0.83, 0.62, 0.025],
  ];
  for (const [x0, y0, x1, y1, r] of shapes) {
    if (inRound(u, v, x0, y0, x1, y1, r)) return v < y0 + (y1 - y0) * 0.18 ? HI : FG;
  }
  return BG;
}

function png(size) {
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3);
    for (let x = 0; x < size; x++) {
      // 2x2 supersampling for smooth edges
      const acc = [0, 0, 0];
      for (const [dx, dy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
        const c = pixel((x + dx) / size, (y + dy) / size);
        acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2];
      }
      row[1 + x * 3] = acc[0] / 4;
      row[2 + x * 3] = acc[1] / 4;
      row[3 + x * 3] = acc[2] / 4;
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const dir = fileURLToPath(new URL('../icons/', import.meta.url));
mkdirSync(dir, { recursive: true });
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  writeFileSync(dir + name, png(size));
  console.log(`${name} ${size}x${size}`);
}
