// The shared setup provides TanStack Start, React, Tailwind, route aliases, and Nitro.
// Keep custom Vite settings inside the `vite` property to avoid duplicate plugins.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  vite: {
    base: process.env["VITE_BASE_PATH"] || "/apply/",
    server: {
      proxy: {
        "/api": {
          target: process.env["API_PROXY_TARGET"] || "http://127.0.0.1:3001",
          changeOrigin: true,
        },
      },
    },
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
    spa: {
      enabled: true,
      prerender: {
        enabled: true,
        crawlLinks: false,
      },
    },
  },
  nitro: false,
});
