import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('d3-ts-renderer')) return 'vendor-unity';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('react')) return 'vendor-react';
            return 'vendor-misc';
          }
          if (id.includes('unityCosmetics.json')) return 'data-cosmetics';
          if (id.includes('/src/data/roadmaps') || id.includes('/src/data/progressionGuides')) return 'data-guides';
          if (id.includes('/src/data/dungeons') || id.includes('/src/data/metaStuffs')) return 'data-encyclopedia';
          return undefined;
        },
      },
    },
  },
});
