import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBytes = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBytes, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBytes, data, crc]);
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

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function blendPixel(rgba, width, x, y, r, g, b, alpha) {
  if (alpha <= 0) return;
  const idx = (y * width + x) * 4;
  const a = Math.min(1, Math.max(0, alpha));
  const inv = 1 - a;
  rgba[idx] = Math.round(r * a + rgba[idx] * inv);
  rgba[idx + 1] = Math.round(g * a + rgba[idx + 1] * inv);
  rgba[idx + 2] = Math.round(b * a + rgba[idx + 2] * inv);
  rgba[idx + 3] = Math.min(255, Math.round(255 * a + rgba[idx + 3] * inv));
}

function sdfRoundedRect(px, py, cx, cy, halfW, halfH, radius) {
  const dx = Math.abs(px - cx) - (halfW - radius);
  const dy = Math.abs(py - cy) - (halfH - radius);
  const ox = Math.max(dx, 0);
  const oy = Math.max(dy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(dx, dy), 0) - radius;
}

function renderGrimoireIcon(size, { maskable = false } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const bg = [15, 23, 42]; // #0f172a slate-900
  const accent = [29, 78, 216]; // #1d4ed8 blueprint accent
  const accentLight = [147, 197, 253]; // #93c5fd
  const ink = [248, 250, 252]; // #f8fafc
  const gold = [251, 191, 36]; // #fbbf24 field highlight

  const scale = maskable ? 0.68 : 0.84;
  const cx = size / 2;
  const cy = size / 2;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      if (maskable) {
        // Full bleed background for maskable safe zone
        rgba[idx] = bg[0];
        rgba[idx + 1] = bg[1];
        rgba[idx + 2] = bg[2];
        rgba[idx + 3] = 255;
      } else {
        const dBg = sdfRoundedRect(
          x + 0.5,
          y + 0.5,
          cx,
          cy,
          size * 0.46,
          size * 0.46,
          size * 0.2,
        );
        const cov = Math.min(1, Math.max(0, 0.5 - dBg));
        if (cov > 0) {
          rgba[idx] = bg[0];
          rgba[idx + 1] = bg[1];
          rgba[idx + 2] = bg[2];
          rgba[idx + 3] = Math.round(cov * 255);
        }
      }

      // Inner blueprint frame
      const frameHalf = size * 0.36 * scale;
      const dFrame = sdfRoundedRect(
        x + 0.5,
        y + 0.5,
        cx,
        cy,
        frameHalf,
        frameHalf,
        size * 0.1 * scale,
      );
      const frameBorder = Math.abs(dFrame) - size * 0.018 * scale;
      const frameCov = Math.min(1, Math.max(0, 0.5 - frameBorder));
      if (frameCov > 0) {
        blendPixel(rgba, size, x, y, accent[0], accent[1], accent[2], frameCov);
      }

      // Stylized "G" + prompt lines blueprint glyph
      const nx = (x + 0.5 - cx) / (size * scale);
      const ny = (y + 0.5 - cy) / (size * scale);

      // Left vertical spine bar (book / grimoire spine)
      const dSpine = sdfRoundedRect(nx, ny, -0.2, 0, 0.045, 0.24, 0.02);
      const spineCov = Math.min(1, Math.max(0, 0.5 - dSpine * size * scale));
      if (spineCov > 0) {
        blendPixel(
          rgba,
          size,
          x,
          y,
          accentLight[0],
          accentLight[1],
          accentLight[2],
          spineCov,
        );
      }

      // Prompt lines (3 crisp horizontal bars)
      const lines = [
        { cx: 0.05, cy: -0.13, hw: 0.17, hh: 0.032, color: ink },
        { cx: 0.02, cy: 0.0, hw: 0.14, hh: 0.032, color: ink },
        { cx: 0.07, cy: 0.13, hw: 0.19, hh: 0.032, color: gold },
      ];
      for (const line of lines) {
        const dLine = sdfRoundedRect(nx, ny, line.cx, line.cy, line.hw, line.hh, 0.016);
        const lineCov = Math.min(1, Math.max(0, 0.5 - dLine * size * scale));
        if (lineCov > 0) {
          blendPixel(
            rgba,
            size,
            x,
            y,
            line.color[0],
            line.color[1],
            line.color[2],
            lineCov,
          );
        }
      }
    }
  }

  return encodePngRgba(size, size, rgba);
}

const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Grimoire">
  <rect x="20" y="20" width="472" height="472" rx="102" fill="#0f172a"/>
  <rect x="100" y="100" width="312" height="312" rx="44" fill="none" stroke="#1d4ed8" stroke-width="16"/>
  <rect x="150" y="152" width="38" height="208" rx="10" fill="#93c5fd"/>
  <rect x="210" y="182" width="146" height="28" rx="8" fill="#f8fafc"/>
  <rect x="210" y="242" width="122" height="28" rx="8" fill="#f8fafc"/>
  <rect x="210" y="302" width="160" height="28" rx="8" fill="#fbbf24"/>
</svg>
`;

const currentFile = fileURLToPath(import.meta.url);
const webDir = resolve(currentFile, "../..");
const iconsDir = join(webDir, "public", "icons");
mkdirSync(iconsDir, { recursive: true });

writeFileSync(join(iconsDir, "icon.svg"), ICON_SVG, "utf8");
writeFileSync(join(iconsDir, "icon-192.png"), renderGrimoireIcon(192));
writeFileSync(join(iconsDir, "icon-512.png"), renderGrimoireIcon(512));
writeFileSync(
  join(iconsDir, "icon-maskable-512.png"),
  renderGrimoireIcon(512, { maskable: true }),
);

console.log(`Generated PWA icons in ${iconsDir}`);
