#!/usr/bin/env node
/**
 * Generates the extension icons without any image dependencies.
 * Run with: node scripts/generate-icons.mjs
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'public/icon');
const SIZES = [16, 32, 48, 128];
const SS = 4;

const TEAL_TOP = [15, 118, 110];
const TEAL_BOTTOM = [17, 94, 89];
const WHITE = [255, 253, 248];
const CREAM = [244, 241, 232];

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mix(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function insideRoundedRect(x, y, size, radius) {
  if (x < 0 || y < 0 || x > size || y > size) return false;
  const cx = Math.min(Math.max(x, radius), size - radius);
  const cy = Math.min(Math.max(y, radius), size - radius);
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
}

function insidePolygon(px, py, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    const intersects =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi || Number.EPSILON) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function render(size) {
  const big = size * SS;
  const pixels = new Uint8Array(big * big * 4);
  const radius = big * 0.24;

  const wingA = [
    [big * 0.2, big * 0.53],
    [big * 0.82, big * 0.24],
    [big * 0.46, big * 0.58],
  ];
  const wingB = [
    [big * 0.46, big * 0.58],
    [big * 0.82, big * 0.24],
    [big * 0.59, big * 0.79],
  ];

  for (let y = 0; y < big; y += 1) {
    for (let x = 0; x < big; x += 1) {
      const index = (y * big + x) * 4;
      if (!insideRoundedRect(x + 0.5, y + 0.5, big, radius)) continue;

      const t = y / (big - 1);
      let color = mix(TEAL_TOP, TEAL_BOTTOM, t);

      if (insidePolygon(x, y, wingA)) {
        color = t < 0.5 ? WHITE : CREAM;
      } else if (insidePolygon(x, y, wingB)) {
        color = mix(WHITE, CREAM, 0.65);
      }

      pixels[index] = Math.round(color[0]);
      pixels[index + 1] = Math.round(color[1]);
      pixels[index + 2] = Math.round(color[2]);
      pixels[index + 3] = 255;
    }
  }

  // Box-filter down to the target size for smooth edges.
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SS; sy += 1) {
        for (let sx = 0; sx < SS; sx += 1) {
          const src = ((y * SS + sy) * big + (x * SS + sx)) * 4;
          const alpha = pixels[src + 3] / 255;
          r += pixels[src] * alpha;
          g += pixels[src + 1] * alpha;
          b += pixels[src + 2] * alpha;
          a += alpha;
        }
      }
      const dst = (y * size + x) * 4;
      if (a > 0) {
        out[dst] = Math.round(r / a);
        out[dst + 1] = Math.round(g / a);
        out[dst + 2] = Math.round(b / a);
      }
      out[dst + 3] = Math.round((a / (SS * SS)) * 255);
    }
  }
  return out;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])));
  return Buffer.concat([length, typeBytes, data, crc]);
}

function encodePng(size, rgba) {
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(
      raw,
      y * (stride + 1) + 1,
    );
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(outDir, { recursive: true });
for (const size of SIZES) {
  const png = encodePng(size, render(size));
  writeFileSync(resolve(outDir, `${size}.png`), png);
  console.log(`wrote public/icon/${size}.png (${png.length} bytes)`);
}
