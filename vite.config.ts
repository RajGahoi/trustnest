import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
/** Production-only Content-Security-Policy (a <meta> tag, since GitHub Pages can't send headers). */
function cspPlugin(apiOrigin: string) {
  const csp = [
    "default-src 'self'",
    "script-src https://accounts.google.com 'self' https://checkout.razorpay.com",
    "style-src https://accounts.google.com 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    `connect-src https://accounts.google.com 'self' ${apiOrigin} https://api.razorpay.com https://lumberjack.razorpay.com`.replace(/\s+/g, ' ').trim(),
    "frame-src https://accounts.google.com https://api.razorpay.com https://checkout.razorpay.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
  return {
    name: 'trustnest-csp',
    apply: 'build' as const,
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' as const }],
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  let apiOrigin = '';
  try { if (env.VITE_API_BASE_URL) apiOrigin = new URL(env.VITE_API_BASE_URL).origin; } catch { /* ignore bad URL */ }
  return {
  base: './',
  plugins: [react(), cspPlugin(apiOrigin)],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/framer-motion/')) {
            return 'vendor-motion';
          }
          if (id.includes('node_modules/lucide-react/')) {
            return 'vendor-icons';
          }
        }
      }
    },
    chunkSizeWarningLimit: 1200
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true
      },
      '/uploads': {
        target: 'http://localhost:4000',
        changeOrigin: true
      }
    }
  }
};
})
