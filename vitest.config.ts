import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary"],
      include: ["src/lib/server/**/*.ts"],
      exclude: ["src/lib/server/store.ts"],
      thresholds: { lines: 75, functions: 75, branches: 65, statements: 75 },
    },
  },
});
