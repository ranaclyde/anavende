import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/**
 * Montos `numeric(12,2)` como `string` (TECHNICAL-SPEC §7.1): convertirlos a
 * flotante pierde precisión. La única excepción es `lib/money.ts`.
 */
const MONEY_RULE_REASON =
  "Los montos son numeric(12,2) y viajan como string (TECHNICAL-SPEC §7.1). " +
  "Usá lib/money.ts: add, subtract, multiply, sum, compare, formatMoney. " +
  "Convertir a número pierde precisión.";

const moneyRules = {
  "no-restricted-globals": [
    "error",
    { name: "parseFloat", message: MONEY_RULE_REASON },
    {
      name: "parseInt",
      message:
        MONEY_RULE_REASON + " Para enteros usá Number.parseInt explícitamente.",
    },
  ],
  "no-restricted-properties": [
    "error",
    { object: "Number", property: "parseFloat", message: MONEY_RULE_REASON },
  ],
  "no-restricted-syntax": [
    "error",
    {
      selector: 'CallExpression[callee.name="Number"]',
      message: MONEY_RULE_REASON,
    },
    {
      // `+monto` es el mismo error escrito más corto.
      selector: 'UnaryExpression[operator="+"][argument.type!="Literal"]',
      message: MONEY_RULE_REASON,
    },
  ],
};

const eslintConfig = defineConfig([
  globalIgnores([
    ".next/**",
    // El build del gancho de pre-push (`distDir` en `next.config.ts`).
    ".next-verify/**",
    "coverage/**",
    "node_modules/**",
    "next-env.d.ts",
    "db/migrations/**",
  ]),
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.{ts,tsx}"],
    rules: moneyRules,
  },
  {
    files: ["lib/money.ts"],
    rules: {
      "no-restricted-syntax": "off",
    },
  },
]);

export default eslintConfig;
