import path from "node:path";
import { defineConfig } from "vitest/config";

const alias = {
  "@": path.resolve(import.meta.dirname, "src"),
};

export default defineConfig({
  resolve: { alias },
  test: {
    globals: false,
    projects: [
      {
        resolve: { alias },
        test: {
          name: "node",
          environment: "node",
          include: [
            "src/shared/**/*.test.ts",
            "src/domain/**/*.test.ts",
            "src/application/**/*.test.ts",
            "src/infrastructure/**/*.test.ts",
          ],
        },
      },
      {
        resolve: { alias },
        test: {
          name: "ui",
          environment: "jsdom",
          testTimeout: 15_000,
          setupFiles: ["src/ui/__tests__/setup.ts"],
          include: ["src/ui/**/*.test.{ts,tsx}"],
        },
      },
    ],
  },
});
