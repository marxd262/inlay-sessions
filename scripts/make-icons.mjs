// Renders the app icons (public/icons/*.png) from the Inlay Sessions mark (src/shell/inlay-mark.svg): a pearl dot,
// like a fret inlay, on graphite. Node built-ins only. Run once after changing the mark: node scripts/make-icons.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const GRAPHITE = hex("#1c1c1e"); // --card of the dark design
const DOT = hex("#7cb6f2"); // the pearl-blue accent
const DOT_R = 4.7; // r=150 of the mark's 512 viewBox, in 16 units

/** Colour of the mark at (x, y) in its 16-unit viewBox, or null outside the rounded square (bleed: no square). */
function markAt(x, y, bleed = false) {
  const r = 3.5;
  const cx = Math.min(Math.max(x, r), 16 - r);
  const cy = Math.min(Math.max(y, r), 16 - r);
  if (!bleed && (x < 0 || y < 0 || x > 16 || y > 16 || (x - cx) ** 2 + (y - cy) ** 2 > r * r)) return null;
  if ((x - 8) ** 2 + (y - 8) ** 2 <= DOT_R * DOT_R) return DOT;
  return GRAPHITE;
}

/** RGBA pixels, 4×4 supersampled. maskable: full graphite square, the mark in the central 80 % (the safe zone). */
function render(size, maskable) {
  const px = Buffer.alloc(size * size * 4);
  const S = 4;
  for (let py = 0; py < size; py++)
    for (let pxi = 0; pxi < size; pxi++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < S; sy++)
        for (let sx = 0; sx < S; sx++) {
          let u = ((pxi + (sx + 0.5) / S) / size) * 16;
          let v = ((py + (sy + 0.5) / S) / size) * 16;
          if (maskable) [u, v] = [(u - 1.6) / 0.8, (v - 1.6) / 0.8];
          const c = markAt(u, v, maskable);
          if (!c) continue;
          r += c[0]; g += c[1]; b += c[2]; a++;
        }
      const i = (py * size + pxi) * 4;
      if (a) [px[i], px[i + 1], px[i + 2]] = [Math.round(r / a), Math.round(g / a), Math.round(b / a)];
      px[i + 3] = Math.round((a / (S * S)) * 255);
    }
  return px;
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const x of buf) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
  const rows = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) rgba.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); // filter 0
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

mkdirSync("public/icons", { recursive: true });
for (const [name, size, maskable] of [["icon-192", 192, false], ["icon-512", 512, false], ["icon-maskable-512", 512, true]]) {
  writeFileSync(`public/icons/${name}.png`, png(size, render(size, maskable)));
  console.log(`public/icons/${name}.png`);
}
