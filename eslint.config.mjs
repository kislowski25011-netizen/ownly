import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // The service client skips Row Level Security. Only the reminder job may use it.
    files: ["src/**"],
    ignores: ["src/features/reminders/**"],
    rules: {
      "no-restricted-imports": ["error", { paths: ["@/lib/supabase/service"] }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Skills are copies of other projects.
    ".claude/**",
  ]),
]);

export default eslintConfig;
