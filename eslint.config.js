import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**", "node_modules/**", "outputs/**"] },
  ...tseslint.configs.recommended,
);
