import { defineConfig, loadEnv } from "vite";
import process from "node:process";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Proxy API requests in development so the React app does not hardcode localhost URLs.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      "/api": {
        target: "http://127.0.0.1:" + (loadEnv(mode, process.cwd(), "PORT").PORT || "5000"),
        changeOrigin: true,
      },
    },
  },
}));
