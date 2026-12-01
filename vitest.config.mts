import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    // Mirrors the `paths` in tsconfig.json (only the aliases the tests need).
    alias: {
      "@/": r("./src/"),
      "@lib/": r("./src/lib/"),
      "@data/": r("./src/data/"),
      "@audio/": r("./src/audio/"),
      "@world/": r("./src/world/"),
      "@hooks/": r("./src/hooks/"),
      "@stores/": r("./src/stores/"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    // The pure logic is fast; a hung test is a bug, not a slow machine.
    testTimeout: 10_000,
  },
});
