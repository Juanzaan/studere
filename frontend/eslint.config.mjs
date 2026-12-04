import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default [
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Chart and parser glue uses `any` on purpose; keep it visible, not blocking.
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      // Most hits read localStorage after mount (it does not exist on the
      // server), which has to happen in an effect. Keep them visible.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  { ignores: [".next/**", ".next-dev/**", "out/**", "public/**", "next-env.d.ts", "coverage/**", "playwright-report/**", "test-results/**"] },
];
