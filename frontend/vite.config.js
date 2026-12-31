import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The backend (Node.js, port 4001) serves the API in development and serves dist/ in production.
// API_TARGET can point the dev proxy somewhere else, e.g. API_TARGET=http://127.0.0.1:4011 npm run dev
const target = process.env.API_TARGET || 'http://127.0.0.1:4001';
const proxy = {
  '/api': { target, changeOrigin: false },
  '/export': { target, changeOrigin: false }
};

// BASE_PATH=/thebillion-dashboard npm run build → assets under that prefix (see src/base.js)
const base = ('/' + String(process.env.BASE_PATH || '').replace(/^\/+|\/+$/g, '') + '/').replace(/^\/\/$/, '/');

// Cloudflare keeps /css/* for 7 days: give the stylesheet links a version that changes with each build
const v = Date.now().toString(36);
const cssVersion = { name: 'css-version', transformIndexHtml: { order: 'post', handler: html => html.replace(/(href="[^"]*\/css\/[\w.-]+\.css)"/g, `$1?v=${v}"`) } };

export default defineConfig({
  base,
  plugins: [react(), cssVersion],
  server: { port: 5173, strictPort: true, proxy },
  preview: { port: 4173, proxy },
  build: { outDir: 'dist', sourcemap: false }
});
