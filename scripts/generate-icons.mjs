import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

const BG_COLOR = [0x0d, 0x94, 0x88]; // #0d9488
const FG_COLOR = [0xff, 0xff, 0xff]; // #ffffff

// Precompute CRC32 table
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rawPixels, hasAlpha) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = hasAlpha ? 6 : 2; // RGBA or RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const channels = hasAlpha ? 4 : 3;
  const stride = width * channels;
  const filtered = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    filtered[rowStart] = 0; // filter type None
    rawPixels.copy(filtered, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const idatData = zlib.deflateSync(filtered, { level: 9 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idatData),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

// Evaluate cubic Bezier curve
function cubicBezier(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return [
    mt2 * mt * p0[0] + 3 * mt2 * t * p1[0] + 3 * mt * t2 * p2[0] + t2 * t * p3[0],
    mt2 * mt * p0[1] + 3 * mt2 * t * p1[1] + 3 * mt * t2 * p2[1] + t2 * t * p3[1],
  ];
}

// Exact path from public/icon.svg:
// M32 30
// c-7.2 0-12.5 5.2-12.5 11.4
// c 0 4.6 3.5 7.6 8 7.6
// c 1.9 0 3.2-.7 4.5-.7
// s 2.6.7 4.5.7
// c 4.5 0 8-3 8-7.6
// C 44.5 35.2 39.2 30 32 30z
function buildPadPolygon(stepsPerSeg = 40) {
  const segments = [
    [[32, 30], [24.8, 30], [19.5, 35.2], [19.5, 41.4]],
    [[19.5, 41.4], [19.5, 46.0], [23.0, 49.0], [27.5, 49.0]],
    [[27.5, 49.0], [29.4, 49.0], [30.7, 48.3], [32.0, 48.3]],
    // smooth curve 's': reflected control point of [30.7, 48.3] across [32.0, 48.3] is [33.3, 48.3]
    [[32.0, 48.3], [33.3, 48.3], [34.6, 49.0], [36.5, 49.0]],
    [[36.5, 49.0], [41.0, 49.0], [44.5, 46.0], [44.5, 41.4]],
    [[44.5, 41.4], [44.5, 35.2], [39.2, 30.0], [32.0, 30.0]],
  ];
  const pts = [];
  for (const [p0, p1, p2, p3] of segments) {
    for (let i = 0; i < stepsPerSeg; i++) {
      pts.push(cubicBezier(p0, p1, p2, p3, i / stepsPerSeg));
    }
  }
  return pts;
}

const PAD_POLYGON = buildPadPolygon(48);

function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function makeRotatedEllipse(cx, cy, rx, ry, deg) {
  const rad = (-deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { cx, cy, rx, ry, cos, sin };
}

const TOES = [
  makeRotatedEllipse(20, 24, 4.5, 6, 0),
  makeRotatedEllipse(32, 19, 4.5, 6, 0),
  makeRotatedEllipse(44, 24, 4.5, 6, 0),
  makeRotatedEllipse(15, 35, 4, 5.5, -18),
  makeRotatedEllipse(49, 35, 4, 5.5, 18),
];

function isInPaw(x, y) {
  // Quick bounding box rejection
  if (x < 9 || x > 55 || y < 12 || y > 50) return false;
  for (const t of TOES) {
    const dx = x - t.cx;
    const dy = y - t.cy;
    const lx = dx * t.cos - dy * t.sin;
    const ly = dx * t.sin + dy * t.cos;
    if ((lx * lx) / (t.rx * t.rx) + (ly * ly) / (t.ry * t.ry) <= 1) {
      return true;
    }
  }
  return pointInPolygon(x, y, PAD_POLYGON);
}

function isInRoundedRect(x, y, w, h, r) {
  if (x < 0 || x >= w || y < 0 || y >= h) return false;
  if (r <= 0) return true;
  const qx = Math.max(Math.abs(x - w / 2) - (w / 2 - r), 0);
  const qy = Math.max(Math.abs(y - h / 2) - (h / 2 - r), 0);
  return qx * qx + qy * qy <= r * r;
}

function renderIcon({ size, roundedRadius = 0, pawScale = 1, hasAlpha = true, ssaa = 4 }) {
  const channels = hasAlpha ? 4 : 3;
  const pixels = Buffer.alloc(size * size * channels);
  const samples = ssaa * ssaa;
  const viewSize = 64;
  const center = viewSize / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let bgCount = 0;
      let fgCount = 0;

      for (let sy = 0; sy < ssaa; sy++) {
        const py = y + (sy + 0.5) / ssaa;
        const vy = (py / size) * viewSize;
        const pawY = center + (vy - center) / pawScale;

        for (let sx = 0; sx < ssaa; sx++) {
          const px = x + (sx + 0.5) / ssaa;
          const vx = (px / size) * viewSize;

          if (!hasAlpha || isInRoundedRect(px, py, size, size, roundedRadius)) {
            bgCount++;
            const pawX = center + (vx - center) / pawScale;
            if (isInPaw(pawX, pawY)) {
              fgCount++;
            }
          }
        }
      }

      const idx = (y * size + x) * channels;
      if (bgCount === 0) {
        pixels[idx] = 0;
        pixels[idx + 1] = 0;
        pixels[idx + 2] = 0;
        if (hasAlpha) pixels[idx + 3] = 0;
      } else {
        const fgRatio = fgCount / bgCount;
        const r = Math.round(BG_COLOR[0] * (1 - fgRatio) + FG_COLOR[0] * fgRatio);
        const g = Math.round(BG_COLOR[1] * (1 - fgRatio) + FG_COLOR[1] * fgRatio);
        const b = Math.round(BG_COLOR[2] * (1 - fgRatio) + FG_COLOR[2] * fgRatio);
        pixels[idx] = r;
        pixels[idx + 1] = g;
        pixels[idx + 2] = b;
        if (hasAlpha) {
          pixels[idx + 3] = Math.round((bgCount / samples) * 255);
        }
      }
    }
  }

  return encodePng(size, size, pixels, hasAlpha);
}

const targets = [
  {
    name: 'icon-192.png',
    size: 192,
    roundedRadius: 48,
    pawScale: 1,
    hasAlpha: true,
    ssaa: 4,
  },
  {
    name: 'icon-512.png',
    size: 512,
    roundedRadius: 128,
    pawScale: 1,
    hasAlpha: true,
    ssaa: 4,
  },
  {
    name: 'icon-maskable-512.png',
    size: 512,
    roundedRadius: 0,
    pawScale: 0.72,
    hasAlpha: false,
    ssaa: 4,
  },
  {
    name: 'apple-touch-icon.png',
    size: 180,
    roundedRadius: 0,
    pawScale: 0.82,
    hasAlpha: false,
    ssaa: 4,
  },
];

fs.mkdirSync(PUBLIC_DIR, { recursive: true });

for (const t of targets) {
  const buf = renderIcon(t);
  const outPath = path.join(PUBLIC_DIR, t.name);
  fs.writeFileSync(outPath, buf);
  console.log(`Generated ${t.name}: ${t.size}x${t.size}, ${buf.length} bytes, alpha=${t.hasAlpha}`);
}
