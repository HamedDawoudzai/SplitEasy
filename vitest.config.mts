import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    // API tests share one SQLite file, so run test files sequentially.
    fileParallelism: false,
    env: {
      DATABASE_URL: "file:./test.db",
      NEXTAUTH_SECRET: "test-only-secret",
      CHECKPOINT_DISABLE: "1",
    },
  },
});
