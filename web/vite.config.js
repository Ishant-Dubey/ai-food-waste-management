import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    // Modern-browser target: skip legacy syntax transforms/helpers.
    target: 'es2022',
    modulePreload: {
      // All evergreen browsers support modulepreload natively; skip the polyfill.
      polyfill: false,
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/');
          if (!norm.includes('node_modules')) return;
          if (norm.includes('/three/')) return 'three-vendor';
          if (norm.includes('/recharts/') || norm.includes('/d3-') || norm.includes('/victory-vendor/')) {
            return 'charts-vendor';
          }
          if (norm.includes('/motion/') || norm.includes('/framer-motion/')) return 'motion-vendor';
          if (norm.includes('/lucide-react/')) return 'icons-vendor';
          if (
            norm.includes('/react-router') ||
            norm.includes('/react-dom/') ||
            norm.includes('/react/') ||
            norm.includes('/clsx/') ||
            norm.includes('/tailwind-merge/')
          ) {
            return 'react-vendor';
          }
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_PROXY_TARGET || 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
});
