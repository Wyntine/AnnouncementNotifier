import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [svelte()],
  build: {
    // Built into the server's static directory.
    outDir: "../../dist/client",
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    // Allow access via the tailnet's MagicDNS name (tailscale serve).
    allowedHosts: [".tail5432d7.ts.net"],
    proxy: {
      "/api": "http://localhost:3000",
    },
    watch: {
      // The filesystem watcher misses changes on this setup; poll instead.
      usePolling: true,
      interval: 300,
    },
  },
});
