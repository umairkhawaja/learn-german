import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// base "./" keeps asset paths relative so it works at a domain root
// (Netlify/Cloudflare) and under a GitHub Pages project subpath alike.
export default defineConfig({
  base: "./",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["apple-touch-icon.png", "favicon.png"],
      manifest: {
        name: "Learn German",
        short_name: "Learn German",
        description: "German vocabulary and grammar trainer with spaced repetition, listening, typing and a grammar reference.",
        lang: "en",
        categories: ["education"],
        theme_color: "#12151c",
        background_color: "#12151c",
        display: "standalone",
        orientation: "portrait",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
        ]
      },
      workbox: { globPatterns: ["**/*.{js,css,html,png,svg,woff2,json}"] }
    })
  ]
});
