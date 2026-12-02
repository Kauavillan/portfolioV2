// Renders the PNG icons from the same mark as `src/app/icon.svg`:
//   src/app/apple-icon.png       180×180  (iOS home screen; iOS rounds it itself)
//   public/pwa/icon-192.png      192×192  (manifest, purpose "any")
//   public/pwa/icon-512.png      512×512  (manifest, purpose "any")
//   public/pwa/icon-maskable-512.png      (manifest, purpose "maskable", full-bleed)
//
// Run `pnpm run generate:icons` after changing the mark. Needs `sharp`.

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const mark = (rx) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ff7a59"/>
      <stop offset="1" stop-color="#7da2ff"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="${rx}" fill="#06070e"/>
  <circle cx="32" cy="32" r="17" fill="none" stroke="url(#g)" stroke-width="4"/>
  <circle cx="45" cy="21" r="4.5" fill="#ff7a59"/>
  <circle cx="32" cy="32" r="4" fill="#eceaf3"/>
</svg>`;

const targets = [
  { file: "src/app/apple-icon.png", size: 180, rx: 0 },
  { file: "public/pwa/icon-192.png", size: 192, rx: 14 },
  { file: "public/pwa/icon-512.png", size: 512, rx: 14 },
  { file: "public/pwa/icon-maskable-512.png", size: 512, rx: 0 },
];

for (const { file, size, rx } of targets) {
  const out = path.join(root, file);
  await mkdir(path.dirname(out), { recursive: true });
  const png = await sharp(Buffer.from(mark(rx)), { density: 384 })
    .resize(size, size)
    .png({ compressionLevel: 9, palette: true })
    .toBuffer();
  await writeFile(out, png);
  console.log(`${file}  ${size}×${size}  ${(png.length / 1024).toFixed(1)} KB`);
}
