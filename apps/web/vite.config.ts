import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: Number(process.env.WEB_PORT ?? 17778),
    strictPort: true,
    proxy: {
      "/rpc": {
        target: `http://127.0.0.1:${Number(process.env.SERVER_PORT ?? 17777)}`,
        changeOrigin: true,
      },
      "/health": {
        target: `http://127.0.0.1:${Number(process.env.SERVER_PORT ?? 17777)}`,
        changeOrigin: true,
      },
    },
  },
});
