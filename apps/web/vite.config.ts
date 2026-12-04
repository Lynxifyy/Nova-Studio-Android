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
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      onwarn(warning, warn) {
        if (warning.code === 'INVALID_ANNOTATION' && warning.id?.includes('/zod/')) return;
        warn(warning);
      },
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules') && !id.includes('/packages/core/')) return undefined;
          if (id.includes('/packages/core/')) return 'nova-core';
          if (id.includes('@codemirror') || id.includes('@uiw/')) return 'code-editor';
          if (id.includes('lucide-react')) return 'icons';
          if (id.includes('zod')) return 'validation';
          if (id.includes('react')) return 'react';
          return 'vendor';
        },
      },
    },
  },
});
