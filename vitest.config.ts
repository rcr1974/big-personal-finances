import path from "node:path";
import { defineConfig } from "vitest/config";

const alias = {
  "@": path.resolve(import.meta.dirname, "src"),
};

export default defineConfig({
  resolve: { alias },
  test: {
    globals: false,
    coverage: {
      provider: "v8",
      // Usar text-summary (no text) para evitar volcar ~870 filas en consola/contexto; el detalle por archivo queda en coverage/index.html.
      reporter: ["text-summary", "json-summary", "html"],
      reportsDirectory: "./coverage",
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/__tests__/**",
        "src/**/*.test.{ts,tsx}",
        "src/**/*.spec.{ts,tsx}",
        "src/**/*.d.ts",
        "src/domain/ports/**",
        "src/domain/**/index.ts",
        "src/infrastructure/http/entry.ts",
        "src/infrastructure/http/types.ts",
        "src/infrastructure/persistence/drizzle/migrate.ts",
        "src/ui/main.tsx",
        "src/ui/App.tsx",
        "src/ui/**/*.types.ts",
      ],
      thresholds: {
        lines: 88,
        statements: 88,
        functions: 88,
        branches: 80,
        "src/shared/**/*.ts": {
          lines: 94,
          statements: 94,
          functions: 95,
          branches: 90,
        },
        "src/domain/**/*.ts": {
          lines: 90,
          statements: 90,
          functions: 95,
          branches: 84,
        },
        "src/application/**/*.ts": {
          lines: 90,
          statements: 90,
          functions: 94,
          branches: 82,
        },
        "src/infrastructure/**/*.ts": {
          lines: 90,
          statements: 90,
          functions: 90,
          branches: 80,
        },
        "src/ui/**/*.{ts,tsx}": {
          lines: 82,
          statements: 82,
          functions: 82,
          branches: 75,
        },
      },
    },
    projects: [
      {
        resolve: { alias },
        test: {
          name: "node",
          environment: "node",
          testTimeout: 15_000,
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
