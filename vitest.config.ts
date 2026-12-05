import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";
import path from "path";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    // Include only .test.tsx files - these are Vitest tests
    // .test.ts files use Node.js test runner and are run separately
    include: ["tests/**/*.test.tsx"],
    // Configure Vite for test environment so source files are compiled with production-like env
    vite: {
      plugins: [tsconfigPaths()],
      resolve: {
        alias: {
          "@": path.resolve(__dirname, "./src"),
        },
      },
      define: {
        "import.meta.env.VITE_API_URL": '"http://localhost:5000/api"',
        "import.meta.env.VITE_SOCKET_URL": '"http://localhost:5000"',
        "import.meta.env.DEV": "false",
        "import.meta.env.PROD": "true",
        "import.meta.env.MODE": '"test"',
        "import.meta.env.BASE_URL": '"/"',
        "import.meta.env.SSR": "false",
      },
    },
  },
});
