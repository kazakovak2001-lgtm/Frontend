import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    // Include only .test.tsx files - these are Vitest tests
    // .test.ts files use Node.js test runner and are run separately
    include: ["tests/**/*.test.tsx"],
  },
});
