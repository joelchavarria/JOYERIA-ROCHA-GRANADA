import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { assertPublicViteEnvironment } from "./scripts/check-public-key.mjs";

export default defineConfig(({ command, mode }) => {
  if (command === "build") {
    const env = loadEnv(mode, process.cwd(), "VITE_");
    assertPublicViteEnvironment(env);
  }
  return { plugins: [react()] };
});
