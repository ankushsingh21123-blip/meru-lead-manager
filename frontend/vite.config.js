import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev only: /api calls are proxied to the Express backend on port 3001,
// so the frontend never hard-codes a backend URL. In production the
// Express server serves this build, so the proxy is not used.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
});
