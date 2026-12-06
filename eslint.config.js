import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**"] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ["**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // O TypeScript já confere os nomes; o no-undef não conhece os tipos do DOM.
      "no-undef": "off",
      // Com noUncheckedIndexedAccess, o "!" marca o índice que o código acabou de conferir.
      "@typescript-eslint/no-non-null-assertion": "off",
    },
  },
  {
    // O kit roda dentro de qualquer painel e de qualquer host: não pode depender do motor.
    files: ["packages/kit/src/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: ["**/apps/**", "react", "react-dom"] }],
    },
  },
);
