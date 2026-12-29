import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The SPA is served by the existing Fastify server from web/dist at the same
// origin, so base is "/". In dev, proxy /api to the Fastify server on :3020.
export default defineConfig({
  plugins: [react()],
  base: "/",
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
  server: {
    proxy: {
      "/api": {
        target: "http://localhost:3020",
        changeOrigin: true,
      },
    },
  },
});
