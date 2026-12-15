import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const assetsDir = path.resolve(__dirname, '../assets');

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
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

function encodePngRgba(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter: None
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const margin = size * 0.06;
  const radius = size * 0.22;
  const innerSize = size - margin * 2;

  const setPixel = (x, y, r, g, b, a = 255) => {
    const idx = (y * size + x) * 4;
    buf[idx] = r;
    buf[idx + 1] = g;
    buf[idx + 2] = b;
    buf[idx + 3] = a;
  };

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      // Rounded rectangle SDF
      const px = x + 0.5 - size / 2;
      const py = y + 0.5 - size / 2;
      const half = innerSize / 2 - radius;
      const dx = Math.max(Math.abs(px) - half, 0);
      const dy = Math.max(Math.abs(py) - half, 0);
      const dist = Math.hypot(dx, dy) - radius;

      if (dist > 0.75) {
        setPixel(x, y, 0, 0, 0, 0);
        continue;
      }

      const alpha = dist > -0.75 ? Math.round(((0.75 - dist) / 1.5) * 255) : 255;

      // Smooth blue-indigo gradient background
      const t = (x + y) / (2 * size);
      let r = Math.round(37 + (99 - 37) * t);
      let g = Math.round(99 + (102 - 99) * t);
      let b = Math.round(235 + (241 - 235) * t);

      // Draw 3 ascending token analytics bars in crisp white inside the badge
      const nx = (x + 0.5) / size;
      const ny = (y + 0.5) / size;

      const inBar1 = nx >= 0.23 && nx <= 0.35 && ny >= 0.50 && ny <= 0.76;
      const inBar2 = nx >= 0.44 && nx <= 0.56 && ny >= 0.34 && ny <= 0.76;
      const inBar3 = nx >= 0.65 && nx <= 0.77 && ny >= 0.22 && ny <= 0.76;

      // Subtle emerald accent cap on tallest bar
      const inCap = nx >= 0.65 && nx <= 0.77 && ny >= 0.22 && ny <= 0.31;

      if (inCap) {
        r = 52;
        g = 211;
        b = 153;
      } else if (inBar1 || inBar2 || inBar3) {
        r = 255;
        g = 255;
        b = 255;
      }

      setPixel(x, y, r, g, b, alpha);
    }
  }

  return encodePngRgba(size, size, buf);
}

function encodeIco(frames) {
  const count = frames.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: 1 = icon
  header.writeUInt16LE(count, 4);

  const entries = [];
  let offset = 6 + count * 16;

  for (const { size, png } of frames) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0; // colorCount
    entry[3] = 0; // reserved
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bitCount
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...entries, ...frames.map((f) => f.png)]);
}

fs.mkdirSync(assetsDir, { recursive: true });
const icon256 = renderIcon(256);
const icon512 = renderIcon(512);
const trayIcon = renderIcon(32);
const icoFrames = [16, 24, 32, 48, 64, 128, 256].map((size) => ({
  size,
  png: size === 256 ? icon256 : size === 32 ? trayIcon : renderIcon(size),
}));

fs.writeFileSync(path.join(assetsDir, 'icon-256.png'), icon256);
fs.writeFileSync(path.join(assetsDir, 'icon-512.png'), icon512);
fs.writeFileSync(path.join(assetsDir, 'tray-icon.png'), trayIcon);
fs.writeFileSync(path.join(assetsDir, 'icon.ico'), encodeIco(icoFrames));
console.log(
  '[TokenMeter] 生成桌面端图标完成: assets/icon-256.png, assets/icon-512.png, assets/tray-icon.png, assets/icon.ico',
);
