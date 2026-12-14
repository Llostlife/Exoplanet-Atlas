import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  base: command === "build" ? "./" : "/",
  server: { proxy: { "/api": "http://localhost:3000" } }
}));