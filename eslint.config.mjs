import next from "eslint-config-next";

const config = [
  { ignores: ["src/generated/**", ".next/**", "playwright-report/**", "test-results/**"] },
  ...next,
];
export default config;
