import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const publicHmr = process.env.NOVA_PUBLIC_HMR === '1';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 12000,
    host: '0.0.0.0',
    strictPort: false,
    allowedHosts: true,
    hmr: publicHmr ? { clientPort: 443, protocol: 'wss' } : undefined,
    proxy: {
      '/api': { target: 'http://127.0.0.1:12001', changeOrigin: true },
      '/ws': { target: 'ws://127.0.0.1:12001', ws: true },
    },
  },
  build: { outDir: 'dist', sourcemap: false },
});
