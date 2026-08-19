const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SIZES = [16, 32, 48, 128];
const OUTPUT_DIR = path.join(__dirname, '..', 'icons');
const BG_COLOR = [36, 41, 47]; // GitHub dark
const FG_COLOR = [255, 255, 255];

function crc32(buffer) {
  if (!crc32.table) {
    crc32.table = Array.from({ length: 256 }, (_, n) => {
      let c = n;
      for (let k = 0; k < 8; k += 1) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      return c >>> 0;
    });
  }

  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = crc32.table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(size, pixels) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * stride] = 0; // filter: none
    pixels.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  }

  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function inRoundedRect(x, y, size) {
  const margin = size * 0.08;
  const radius = size * 0.2;
  const left = margin;
  const right = size - margin;
  const top = margin;
  const bottom = size - margin;

  if (x < left || x >= right || y < top || y >= bottom) {
    return false;
  }

  const cx = Math.max(left + radius, Math.min(x, right - radius));
  const cy = Math.max(top + radius, Math.min(y, bottom - radius));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function inChineseMiddle(x, y, size) {
  const left = size * 0.25;
  const right = size * 0.75;
  const top = size * 0.3;
  const bottom = size * 0.7;
  const thickness = Math.max(1, Math.round(size * 0.06));

  const inHorizontal = (x, y, y1, y2) => x >= left && x <= right && y >= y1 && y <= y2;
  const inVertical = (x, y, x1, x2) => x >= x1 && x <= x2 && y >= top && y <= bottom;

  const topBar = inHorizontal(x, y, top, top + thickness);
  const bottomBar = inHorizontal(x, y, bottom - thickness, bottom);
  const leftBar = inVertical(x, y, left, left + thickness);
  const rightBar = inVertical(x, y, right - thickness, right);
  const centerBar = x >= size * 0.47 && x <= size * 0.53 && y >= size * 0.22 && y <= size * 0.78;

  return topBar || bottomBar || leftBar || rightBar || centerBar;
}

function createIcon(size) {
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const offset = (y * size + x) * 4;
      if (!inRoundedRect(x, y, size)) {
        pixels[offset + 3] = 0;
        continue;
      }

      pixels[offset] = BG_COLOR[0];
      pixels[offset + 1] = BG_COLOR[1];
      pixels[offset + 2] = BG_COLOR[2];
      pixels[offset + 3] = 255;

      if (inChineseMiddle(x, y, size)) {
        pixels[offset] = FG_COLOR[0];
        pixels[offset + 1] = FG_COLOR[1];
        pixels[offset + 2] = FG_COLOR[2];
      }
    }
  }
  return encodePng(size, pixels);
}

fs.mkdirSync(OUTPUT_DIR, { recursive: true });
for (const size of SIZES) {
  const output = path.join(OUTPUT_DIR, `icon${size}.png`);
  fs.writeFileSync(output, createIcon(size));
  console.log(`Generated ${output}`);
}
