import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Client-only state (localStorage progress, the viewer's time zone, window.location) is read after
      // hydration on purpose, so server and client render the same first frame; fetches also start on mount.
      // Shared state goes through useSyncExternalStore (useLocalStorage); these remaining mount-time reads
      // are the documented exception this rule can't tell apart.
      "react-hooks/set-state-in-effect": "off",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true }],
    },
  },
  globalIgnores([".next/**", ".next-*/**", "out/**", "build/**", "next-env.d.ts", "public/runners/**", "data/**"]),
]);
