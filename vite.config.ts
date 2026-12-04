import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    target: 'es2020',
    cssCodeSplit: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-core', test: /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
            { name: 'vendor-framer', test: /[\\/]node_modules[\\/]framer-motion[\\/]/ },
            { name: 'vendor-icons', test: /[\\/]node_modules[\\/]lucide-react[\\/]/ },
            { name: 'vendor-supabase', test: /[\\/]node_modules[\\/]@supabase[\\/]supabase-js[\\/]/ },
            { name: 'vendor-query', test: /[\\/]node_modules[\\/]@tanstack[\\/]react-query[\\/]/ },
            { name: 'vendor-swiper', test: /[\\/]node_modules[\\/]swiper[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    proxy: mode === 'development' ? {
      // Proxy API requests to Cloudflare Pages Functions server (local dev only)
      '/api': {
        target: 'http://localhost:8789',
        changeOrigin: true,
      },
    } : undefined,
  },
}));
