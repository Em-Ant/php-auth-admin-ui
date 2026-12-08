import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The SPA is served by the php-auth backend from the `gui_admin/` folder behind
// the Slim route `/admin/gui` (server base_path `/id`), i.e. the external URL
// https://<host>/id/admin/gui/. React Router derives its basename from this.
// (The folder is `gui_admin`, the URL path is `admin/gui` — the PHP controller
// bridges the two.)
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "/id/admin/gui/",
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    proxy: {
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api/, ""),
      },
    },
  },
});
