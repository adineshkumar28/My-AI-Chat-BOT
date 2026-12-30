import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react_vendor: ['react', 'react-dom'],
          markdown_vendor: ['react-markdown', 'remark-gfm', 'rehype-highlight'],
          highlight_vendor: ['highlight.js'],
          icons_vendor: ['lucide-react'],
        },
      },
    },
  },
});
