import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import fs from "fs";
import path from "path";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

// Плагин для отдачи статических SEO-страниц в dev-режиме
const serveStaticSeoPages = () => ({
  name: 'serve-static-seo-pages',
  configureServer(server: any) {
    server.middlewares.use((req: any, _res: any, next: any) => {
      const url = req.url?.split('?')[0];
      if (url && url.startsWith('/grafik-') && url.endsWith('/')) {
        const filePath = path.join(process.cwd(), 'public', url, 'index.html');
        if (fs.existsSync(filePath)) {
          req.url = url + 'index.html';
        }
      }
      next();
    });
  }
});

export default defineConfig({
  envDir: "..", // Позволяет Vite читать корневой .env файл
  plugins: [
    react(),
    serveStaticSeoPages(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.ico", "apple-touch-icon.png"],
      manifest: {
        name: "Планировщик смен",
        short_name: "Смены",
        description: "Планирование смен, учёт рабочего времени и отпусков для микробизнеса",
        theme_color: "#2563eb",
        background_color: "#f8fafc",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        scope: "/",
        lang: "ru",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
        ],
      },
      workbox: {
        // Для SPA-навигаций офлайн-режима используем корневой index.html,
        // но НЕ перехватываем маршруты приложения и API
        navigateFallback: "index.html",
        navigateFallbackDenylist: [
          /^\/demo/,      // демо-дашборд и все его подмаршруты
          /^\/api/,       // бэкенд
          /^\/login/,
          /^\/app/,
          /^\/auth/,      // auth-чанки и связанные маршруты
          /^\/grafik-/,   // пререндеренные SEO-страницы отдаёт nginx
        ],
        cleanupOutdatedCaches: true, // удалять кэши прошлых деплоев
        runtimeCaching: [
          {
            // навигации по HTML: сначала сеть, кэш — только если сеть недоступна
            urlPattern: ({ request }: { request: Request }) => request.mode === "navigate",
            handler: "NetworkFirst",
            options: {
              cacheName: "html-cache",
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  build: {
    outDir: "dist",
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            // В vendor кладем ТОЛЬКО ядро React
            if (
              id.includes("react") ||
              id.includes("react-dom") ||
              id.includes("react-router-dom") ||
              id.includes("zustand")
            ) {
              return "react-vendor";
            }
            // Остальное (docx, axios, lucide и т.д.) Rollup сам разобьет на чанки
          }
        },
      },
    },
  },
});
