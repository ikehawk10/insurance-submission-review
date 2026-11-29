import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/** Prefer 127.0.0.1 to avoid macOS/Windows localhost IPv6 proxy misses. */
const apiProxy = {
  "/api": {
    target: "http://127.0.0.1:3001",
    changeOrigin: true,
  },
} as const;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { ...apiProxy },
  },
  preview: {
    port: 4173,
    proxy: { ...apiProxy },
  },
});
