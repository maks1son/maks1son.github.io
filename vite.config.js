import { offlineBuild, serveOcr } from "./scripts/offline-build.js";
import { defineConfig } from "vite";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [
    offlineBuild,
    {
      name: "ocr-bytes",
      configureServer: serveOcr,
      configurePreviewServer: serveOcr,
    },
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
      },
    },
  },
});
