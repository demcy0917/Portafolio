import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  // El copiloto corre aparte en desarrollo: `npm run copiloto`.
  server: { proxy: { "/api": "http://localhost:8790" } },
  build: {
    target: "es2022",
    // three.js pesa cerca de 1 MB y va en su propio archivo: se descarga después del texto.
    chunkSizeWarningLimit: 1100,
  },
});
