import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function collectDistFiles(dir: string, rootDir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectDistFiles(fullPath, rootDir));
    } else if (entry.isFile()) {
      const rel = path.relative(rootDir, fullPath).replace(/\\/g, '/');
      if (rel === 'sw.js' || rel === '404.html') continue;
      if (rel.endsWith('.map')) continue;
      results.push(rel);
    }
  }
  return results;
}

function pwaPrecachePlugin(): Plugin {
  let outDir = 'dist';
  let rootDir = process.cwd();

  return {
    name: 'suivi-animaux-pwa-precache',
    apply: 'build',
    configResolved(config) {
      rootDir = config.root;
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const swPath = path.join(outDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const files = collectDistFiles(outDir, outDir).sort();
      const hash = crypto.createHash('sha256');
      for (const rel of files) {
        hash.update(rel);
        hash.update(fs.readFileSync(path.join(outDir, rel)));
      }
      const version = hash.digest('hex').slice(0, 10);
      const precacheUrls = ['./', ...files.map((rel) => `./${rel}`)];

      let swContent = fs.readFileSync(swPath, 'utf8');
      swContent = swContent.replace(
        /const CACHE_VERSION = ['"][^'"]*['"];/,
        `const CACHE_VERSION = '${version}';`
      );
      swContent = swContent.replace(
        /const PRECACHE_URLS = \[[\s\S]*?\];/,
        `const PRECACHE_URLS = ${JSON.stringify(precacheUrls, null, 2)};`
      );

      fs.writeFileSync(swPath, swContent, 'utf8');
      // eslint-disable-next-line no-console
      console.log(
        `[pwa-precache] Injected ${precacheUrls.length} URLs (version ${version}) into ${path.relative(rootDir, swPath)}`
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), pwaPrecachePlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('firebase') || id.includes('@firebase')) {
              return 'firebase';
            }
            if (id.includes('lucide-react')) {
              return 'icons';
            }
            if (id.includes('react-dom') || id.includes('/react/') || id.includes('\\react\\') || id.includes('scheduler')) {
              return 'react-vendor';
            }
          }
          return undefined;
        },
      },
    },
  },
});
