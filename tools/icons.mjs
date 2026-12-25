// Generate clean Muji graph-paper place-value icons for column-math (180, 192, 512).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}
function inRoundedRect(x, y, cx, cy, hw, hh, r) {
  const dx = Math.max(Math.abs(x - cx) - (hw - r), 0);
  const dy = Math.max(Math.abs(y - cy) - (hh - r), 0);
  return dx * dx + dy * dy <= r * r;
}

mkdirSync('icons', { recursive: true });

// 4 mineral-ink place-value columns on warm unbleached graph paper (#f6f3eb)
const cols = [
  { color: 0x3e4a7a, tint: 0xe6eaf4 }, // 千 Thousands
  { color: 0x345747, tint: 0xe5efe9 }, // 百 Hundreds
  { color: 0x245f66, tint: 0xe2eff1 }, // 十 Tens
  { color: 0x9a4d2e, tint: 0xf4e4dc }  // 個 Ones
];

for (const n of [180, 192, 512]) {
  const raw = Buffer.alloc((n * 3 + 1) * n);
  const pad = n * 0.14;
  const inner = n - pad * 2;
  const gap = n * 0.032;
  const colW = (inner - gap * 3) / 4;
  const gridStep = n / 12;

  for (let y = 0; y < n; y++) {
    raw[y * (n * 3 + 1)] = 0;
    for (let x = 0; x < n; x++) {
      let color = 0xf6f3eb; // warm Muji paper

      // Subtle graph-paper hairlines
      const gx = x % gridStep;
      const gy = y % gridStep;
      if (gx < Math.max(1, n * 0.006) || gy < Math.max(1, n * 0.006)) {
        color = 0xe4e0d3;
      }

      // Outer rounded notebook frame border
      const onBorder =
        inRoundedRect(x, y, n / 2, n / 2, n * 0.44, n * 0.44, n * 0.08) &&
        !inRoundedRect(x, y, n / 2, n / 2, n * 0.422, n * 0.422, n * 0.068);
      if (onBorder) color = 0xcfc9b8;

      // 4 colored place-value strips
      for (let i = 0; i < 4; i++) {
        const x0 = pad + i * (colW + gap);
        const cx = x0 + colW / 2;
        // Light column track
        if (inRoundedRect(x, y, cx, n * 0.52, colW / 2, n * 0.30, n * 0.025)) {
          color = cols[i].tint;
        }
        // Top solid mineral header pill
        if (inRoundedRect(x, y, cx, n * 0.28, colW / 2, n * 0.062, n * 0.022)) {
          color = cols[i].color;
        }
        // Crisp digit-dot motif showing descending values / carry dot
        if (i === 0 && inRoundedRect(x, y, cx, n * 0.46, colW * 0.16, colW * 0.16, colW * 0.04)) {
          color = cols[i].color;
        }
        if (i === 1 && inRoundedRect(x, y, cx, n * 0.52, colW * 0.3, n * 0.026, n * 0.01)) {
          color = cols[i].color;
        }
        if (i === 2 && inRoundedRect(x, y, cx, n * 0.52, colW * 0.3, n * 0.026, n * 0.01)) {
          color = cols[i].color;
        }
        if (i === 3 && inRoundedRect(x, y, cx, n * 0.52, colW * 0.3, n * 0.026, n * 0.01)) {
          color = cols[i].color;
        }
        // Horizontal rule across bottom half
        if (Math.abs(y - n * 0.65) < n * 0.014 && x >= pad && x <= n - pad) {
          color = 0x2a2e2b;
        }
        // Result bar in each column (clean geometric bars)
        const barH = [0.032, 0.055, 0.045, 0.062][i] * n;
        if (inRoundedRect(x, y, cx, n * 0.74, colW * 0.34, barH / 2, n * 0.012)) {
          color = cols[i].color;
        }
      }

      // Diagonal borrow slash across first top dot (signature column-math cue!)
      const sx0 = pad + colW * 0.12;
      const sx1 = pad + colW * 0.88;
      const sy0 = n * 0.55;
      const sy1 = n * 0.37;
      if (x >= sx0 && x <= sx1) {
        const t = (x - sx0) / (sx1 - sx0);
        const targetY = sy0 + (sy1 - sy0) * t;
        if (Math.abs(y - targetY) < Math.max(1.4, n * 0.014)) {
          color = 0x9a4d2e;
        }
      }

      raw.writeUIntBE(color, y * (n * 3 + 1) + 1 + x * 3, 3);
    }
  }

  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated icons/app-180.png, app-192.png, app-512.png');
