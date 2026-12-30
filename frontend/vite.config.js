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

export default defineConfig({
  base,
  plugins: [react()],
  server: { port: 5173, strictPort: true, proxy },
  preview: { port: 4173, proxy },
  build: { outDir: 'dist', sourcemap: false }
});
