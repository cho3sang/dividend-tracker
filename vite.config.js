import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Proxy API requests in development so the React app does not hardcode localhost URLs.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true,
      },
    },
  },
});
