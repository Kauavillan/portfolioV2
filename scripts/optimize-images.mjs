#!/usr/bin/env node
// Builds every image the site serves from the originals in `assets-src/`
// (kept out of `public/`, so they are never deployed):
//
//   public/img/projects/<id>-<w>.avif|webp   case-file images, a few widths each
//   public/img/projects/<id>-tex.webp        3D texture (≤ 1024 px), only where `texture: true`
//   public/img/profile-avatar-<w>.avif|webp  the About avatar
//   src/data/project-images.ts               sizes of all of the above (generated)
//
// Run: `pnpm run optimize:images`. Idempotent: same sources → same files; stale
// outputs of an id are removed. WebP is the fallback format (every browser the
// site supports decodes it), AVIF is the preferred one.
//
// Budgets (T31): case image ≤ 150 KB per file, 3D texture ≤ 200 KB. Quality steps
// down until a file fits; the script fails (exit 1) if even the lowest does not.
//
// `sharp` is native: pin the version; if it fails to load, run `pnpm rebuild sharp`.

import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const abs = (rel) => path.join(root, rel);

const CASE_BUDGET = 150 * 1024;
const TEXTURE_BUDGET = 200 * 1024;
const TEXTURE_MAX = 1024;
const MAX_WIDTH = 1600;
const CANDIDATE_WIDTHS = [500, 800, 1200, 1600];
/** Quality ladders, best first. */
const QUALITY = { avif: [64, 56, 46, 36], webp: [86, 78, 70, 60] };

/**
 * `id` is the project id (or "profile-avatar"). `widths: "auto"` derives the
 * ladder from the source size; `texture: true` also emits `<id>-tex.webp`.
 */
const SOURCES = [
  { id: "magipass", src: "assets-src/projects/magipass.png", dir: "public/img/projects", urlDir: "/img/projects", texture: true },
  // Saideira is a variant of the Magipass project (`projects.ts`): same pipeline, keyed by its own id.
  { id: "saideira", src: "assets-src/projects/saideira.png", dir: "public/img/projects", urlDir: "/img/projects", texture: true },
  { id: "qrypt", src: "assets-src/projects/qrypt.png", dir: "public/img/projects", urlDir: "/img/projects" },
  { id: "entropyle", src: "assets-src/projects/entropyle.png", dir: "public/img/projects", urlDir: "/img/projects" },
  { id: "deepquiz", src: "assets-src/projects/deep-quiz.png", dir: "public/img/projects", urlDir: "/img/projects" },
  { id: "wegia", src: "assets-src/projects/wegia.png", dir: "public/img/projects", urlDir: "/img/projects" },
  // Shown at 88 CSS px: 2× and 3× densities.
  { id: "profile-avatar", src: "assets-src/profile-avatar.png", dir: "public/img", urlDir: "/img", widths: [176, 264] },
];

/** 500/800/1200/1600, never above the source; the source width itself if it adds a real step. */
function autoWidths(sourceWidth) {
  const widths = CANDIDATE_WIDTHS.filter((w) => w <= sourceWidth);
  const top = Math.min(sourceWidth, MAX_WIDTH);
  const last = widths.at(-1) ?? 0;
  if (top > last * 1.15) widths.push(top);
  return widths;
}

async function encode(pipeline, format, budget) {
  for (const quality of QUALITY[format]) {
    const buffer =
      format === "avif"
        ? await pipeline.clone().avif({ quality, effort: 5 }).toBuffer()
        : await pipeline.clone().webp({ quality, effort: 6 }).toBuffer();
    if (buffer.length <= budget) return { buffer, quality };
    if (quality === QUALITY[format].at(-1)) return { buffer, quality, over: true };
  }
}

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const rows = [];
const manifest = {};
let failed = false;

async function emit(file, buffer, label, budget) {
  await writeFile(file, buffer);
  const over = budget && buffer.length > budget;
  if (over) failed = true;
  rows.push({ file: path.relative(root, file), label, size: buffer.length, over });
}

for (const source of SOURCES) {
  const outDir = abs(source.dir);
  await mkdir(outDir, { recursive: true });
  const input = sharp(abs(source.src));
  const meta = await input.metadata();
  const widths = source.widths ?? autoWidths(meta.width);
  const keep = new Set();

  for (const w of widths) {
    const pipeline = sharp(abs(source.src)).resize({ width: w, withoutEnlargement: true });
    for (const format of ["avif", "webp"]) {
      const { buffer, quality, over } = await encode(pipeline, format, CASE_BUDGET);
      const name = `${source.id}-${w}.${format}`;
      keep.add(name);
      await emit(path.join(outDir, name), buffer, `${format} q${quality}`, over ? CASE_BUDGET : 0);
    }
  }

  if (source.texture) {
    const pipeline = sharp(abs(source.src)).resize({
      width: TEXTURE_MAX,
      height: TEXTURE_MAX,
      fit: "inside",
      withoutEnlargement: true,
    });
    const { buffer, quality, over } = await encode(pipeline, "webp", TEXTURE_BUDGET);
    const name = `${source.id}-tex.webp`;
    keep.add(name);
    await emit(path.join(outDir, name), buffer, `texture q${quality}`, over ? TEXTURE_BUDGET : 0);
  }

  // Remove stale files of this id (a width that no longer exists, an old format).
  const stale = new RegExp(`^${source.id}-(\\d+|tex)\\.(avif|webp)$`);
  for (const file of await readdir(outDir)) {
    if (stale.test(file) && !keep.has(file)) await rm(path.join(outDir, file));
  }

  const largest = widths.at(-1);
  const height = Math.round((largest * meta.height) / meta.width);
  manifest[source.id] = {
    src: `${source.urlDir}/${source.id}`,
    width: largest,
    height,
    widths,
    ...(source.texture ? { texture: `${source.urlDir}/${source.id}-tex.webp` } : {}),
  };
}

// ── Manifest ────────────────────────────────────────────────────────────
const { "profile-avatar": avatar, ...projects } = manifest;
const literal = (value) =>
  JSON.stringify(value, null, 2)
    .replace(/"([a-zA-Z]+)":/g, "$1:")
    // Keep the width ladders on one line: [500, 800, 1200].
    .replace(/\[\s+([\d,\s]+?)\s+\]/g, (_, nums) => `[${nums.replace(/\s+/g, " ")}]`)
    .replace(/\n/g, "\n");
const out = `// Generated by scripts/optimize-images.mjs — do not edit by hand.
// Run \`pnpm run optimize:images\` after changing anything in assets-src/.
//
// No runtime imports on purpose: scripts/check-i18n.mjs loads this file directly.

import type { OptimizedImage } from "./types";

/** Files: \`\${src}-\${width}.avif\` and \`\${src}-\${width}.webp\` for each width. */
export const PROJECT_IMAGES: Readonly<Record<string, OptimizedImage>> = ${literal(projects)};

export const AVATAR_IMAGE: OptimizedImage = ${literal(avatar)};
`;
await writeFile(abs("src/data/project-images.ts"), out);

// ── Report ──────────────────────────────────────────────────────────────
const wide = Math.max(...rows.map((r) => r.file.length));
for (const r of rows) {
  console.log(`${r.file.padEnd(wide)}  ${kb(r.size).padStart(9)}  ${r.label}${r.over ? "  ← OVER BUDGET" : ""}`);
}
const total = rows.reduce((n, r) => n + r.size, 0);
console.log(`\n${rows.length} files, ${kb(total)} in total (every width and format).`);
if (failed) {
  console.error("Some files exceed their budget even at the lowest quality.");
  process.exit(1);
}
