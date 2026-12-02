#!/usr/bin/env node
// Bundle budget (T34): run after `pnpm run build`.
//
//   · the JS a modern browser downloads for the first paint ("initial") stays
//     under INITIAL_GZIP_KB;
//   · `three` / the world engine and the audio graph are NEVER in it — they are
//     lazy chunks (CLAUDE.md rule 6);
//   · the lazy chunks stay under their own budgets.
//
// `--expect-no-world` is for a build with `NEXT_PUBLIC_DISABLE_WORLD=1`: then no
// chunk may contain three.js at all (the kill switch must really remove it).
//
// Sizes are gzip level 9 of the emitted files (what any CDN serves, or less).

import { readdirSync, readFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const next = path.join(root, ".next");

/** Measured 2026-11-24: 220 KB. Keep a little headroom; raise only with a reason. */
const INITIAL_GZIP_KB = 230;
/** three (≈ 63) + engine (≈ 100), loaded after idle. */
const WORLD_GZIP_KB = 180;
/** Audio graph, loaded when sound is first turned on. */
const AUDIO_GRAPH_GZIP_KB = 10;

const expectNoWorld = process.argv.includes("--expect-no-world");

if (!existsSync(path.join(next, "static/chunks"))) {
  console.error("No build found: run `pnpm run build` first.");
  process.exit(1);
}

const gz = (buffer) => gzipSync(buffer, { level: 9 }).length;
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const problems = [];

// ── Every emitted chunk, classified by what it contains ─────────────────────
const chunkDir = path.join(next, "static/chunks");
const chunks = readdirSync(chunkDir)
  .filter((f) => f.endsWith(".js"))
  .map((file) => {
    const body = readFileSync(path.join(chunkDir, file));
    const text = body.toString("latin1");
    return {
      file,
      size: gz(body),
      world: text.includes("WebGLRenderer"),
      audioGraph: text.includes("createConvolver"),
    };
  });
const byFile = new Map(chunks.map((c) => [c.file, c]));

// ── Initial scripts of each locale's prerendered page ───────────────────────
const initialOf = (locale) => {
  const html = readFileSync(path.join(next, "server/app", `${locale}.html`), "utf8");
  const files = [];
  for (const m of html.matchAll(/<script([^>]*)src="([^"]+)"([^>]*)>/g)) {
    if (/noModule/i.test(m[1] + m[3])) continue; // legacy polyfills: modern browsers skip them
    files.push(m[2].split("/_next/static/chunks/")[1]?.split("?")[0]);
  }
  return files.filter(Boolean);
};

for (const locale of ["en", "pt"]) {
  const files = initialOf(locale);
  const total = files.reduce((n, f) => n + (byFile.get(f)?.size ?? 0), 0);
  console.log(`/${locale === "en" ? "" : locale}  initial JS: ${kb(total)} gzip in ${files.length} files (budget ${INITIAL_GZIP_KB} KB)`);
  if (total > INITIAL_GZIP_KB * 1024) problems.push(`/${locale}: initial JS ${kb(total)} exceeds ${INITIAL_GZIP_KB} KB`);
  for (const f of files) {
    const c = byFile.get(f);
    if (c?.world) problems.push(`/${locale}: three.js / the world engine is in the initial bundle (${f})`);
    if (c?.audioGraph) problems.push(`/${locale}: the audio graph is in the initial bundle (${f})`);
  }
}

// ── Lazy chunks ─────────────────────────────────────────────────────────────
const world = chunks.filter((c) => c.world);
const audio = chunks.filter((c) => c.audioGraph);
const worldTotal = world.reduce((n, c) => n + c.size, 0);
console.log(`world (lazy): ${kb(worldTotal)} gzip in ${world.length} chunk(s)  (budget ${WORLD_GZIP_KB} KB)`);
console.log(`audio graph (lazy): ${audio.map((c) => kb(c.size)).join(", ") || "—"}  (budget ${AUDIO_GRAPH_GZIP_KB} KB)`);

if (expectNoWorld) {
  if (world.length > 0) problems.push(`kill switch build still emits three.js: ${world.map((c) => c.file).join(", ")}`);
} else {
  if (world.length === 0) problems.push("no world chunk found: the engine is not being emitted");
  if (worldTotal > WORLD_GZIP_KB * 1024) problems.push(`world chunks ${kb(worldTotal)} exceed ${WORLD_GZIP_KB} KB`);
  for (const c of audio) {
    if (c.size > AUDIO_GRAPH_GZIP_KB * 1024) problems.push(`audio graph chunk ${c.file} ${kb(c.size)} exceeds ${AUDIO_GRAPH_GZIP_KB} KB`);
  }
}

if (problems.length) {
  console.error(`\n✖ ${problems.length} problem(s):`);
  for (const p of problems) console.error(`  · ${p}`);
  process.exit(1);
}
console.log("\n✔ bundle within budget");
