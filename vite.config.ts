import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createRequire } from 'module';
import path from 'path';

const require = createRequire(import.meta.url);

function dplnDevProxyPlugin(): Plugin {
  return {
    name: 'dodex-dpln-dev-proxy',
    configureServer(server) {
      const { fetchDplnQuestGuide, fetchDplnDungeonGuide } = require('./electron/dplnScraper.cjs');
      const cacheDir = path.resolve(process.cwd(), '.dpln-dev-cache');
      server.middlewares.use('/api/dpln-guide', async (req, res) => {
        try {
          const urlObj = new URL(req.url || '/', 'http://localhost');
          const questName = urlObj.searchParams.get('name') || '';
          const dplnSlug = urlObj.searchParams.get('slug') || '';
          const dungeon = urlObj.searchParams.get('dungeon');
          const data = dungeon
            ? await fetchDplnDungeonGuide(dungeon, cacheDir)
            : await fetchDplnQuestGuide(questName, dplnSlug, cacheDir);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: Boolean(data), data: data || null }));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, data: null }));
        }
      });

      // Dev proxy for Tougli / Barbofus API so Tougli live guides work seamlessly in browser preview
      server.middlewares.use('/api/tougli', async (req, res) => {
        try {
          const suffix = (req.url || '/').replace(/^\/+/, '');
          const upstream = `https://api.tougli.barbofus.com/api/${suffix}`;
          const upRes = await fetch(upstream, {
            headers: {
              Accept: 'application/json',
              'User-Agent': 'DODEX/2.14',
            },
          });
          const body = await upRes.text();
          res.statusCode = upRes.status;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(body);
        } catch {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: 'Tougli proxy unavailable' }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), dplnDevProxyPlugin()],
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
