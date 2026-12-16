import js from "@eslint/js";
import boundaries from "eslint-plugin-boundaries";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: ["dist/**", "node_modules/**", "coverage/**", "scripts/**"],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    plugins: {
      boundaries,
    },
    settings: {
      "import/resolver": {
        typescript: {
          alwaysTryTypes: true,
        },
      },
      "boundaries/include": ["src/**/*"],
      "boundaries/elements": [
        { type: "shared", pattern: "src/shared/**/*", mode: "full" },
        { type: "domain", pattern: "src/domain/**/*", mode: "full" },
        { type: "application", pattern: "src/application/**/*", mode: "full" },
        {
          type: "infrastructure",
          pattern: "src/infrastructure/**/*",
          mode: "full",
        },
        {
          type: "ui-primitives",
          pattern: "src/ui/components/ui/**/*",
          mode: "full",
        },
        {
          type: "ui-domain-components",
          pattern: "src/ui/components/domain/**/*",
          mode: "full",
        },
        {
          type: "ui-components",
          pattern: "src/ui/components/**/*",
          mode: "full",
        },
        { type: "ui-api", pattern: "src/ui/api/**/*", mode: "full" },
        { type: "ui-lib", pattern: "src/ui/lib/**/*", mode: "full" },
        { type: "ui-layout", pattern: "src/ui/layout/**/*", mode: "full" },
        {
          type: "ui-feature",
          pattern: "src/ui/features/*/**/*",
          mode: "full",
          capture: ["featureName"],
        },
        { type: "ui-styles", pattern: "src/ui/styles/**/*", mode: "full" },
        { type: "ui-app", pattern: "src/ui/*", mode: "full" },
        { type: "ui-tests", pattern: "src/ui/__tests__/**/*", mode: "full" },
      ],
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "boundaries/element-types": [
        "error",
        {
          default: "disallow",
          rules: [
            { from: "shared", allow: ["shared"] },
            { from: "domain", allow: ["shared", "domain"] },
            { from: "application", allow: ["shared", "domain", "application"] },
            {
              from: "infrastructure",
              allow: ["shared", "domain", "application", "infrastructure"],
            },
            { from: "ui-lib", allow: ["ui-lib"] },
            { from: "ui-primitives", allow: ["ui-lib", "ui-primitives"] },
            {
              from: "ui-components",
              allow: ["shared", "ui-lib", "ui-primitives", "ui-components"],
            },
            {
              from: "ui-domain-components",
              allow: [
                "shared",
                "ui-lib",
                "ui-primitives",
                "ui-components",
                "ui-domain-components",
                "ui-api",
              ],
            },
            { from: "ui-api", allow: ["shared", "ui-api"] },
            {
              from: "ui-layout",
              allow: [
                "shared",
                "ui-lib",
                "ui-primitives",
                "ui-components",
                "ui-domain-components",
                "ui-api",
                "ui-layout",
              ],
            },
            {
              from: "ui-feature",
              allow: [
                "shared",
                "ui-lib",
                "ui-primitives",
                "ui-components",
                "ui-domain-components",
                "ui-api",
                ["ui-feature", { featureName: "${from.featureName}" }],
              ],
            },
            {
              from: "ui-app",
              allow: [
                "shared",
                "ui-lib",
                "ui-primitives",
                "ui-components",
                "ui-domain-components",
                "ui-api",
                "ui-layout",
                "ui-feature",
                "ui-styles",
                "ui-app",
              ],
            },
            { from: "ui-tests", allow: ["ui-tests"] },
          ],
        },
      ],
    },
  },
  {
    files: ["src/shared/**/*.{ts,tsx}", "src/domain/**/*.{ts,tsx}", "src/application/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "react",
                "react-*",
                "hono",
                "hono/*",
                "@hono/*",
                "drizzle-orm",
                "drizzle-orm/*",
                "@libsql/*",
              ],
              message:
                "Las capas shared, domain y application no pueden depender de frameworks de UI, HTTP o persistencia.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/ui/**/*.{ts,tsx}"],
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": [
        "warn",
        { allowConstantExport: true },
      ],
    },
  },
  {
    files: ["src/ui/components/ui/**/*.{ts,tsx}"],
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
);
