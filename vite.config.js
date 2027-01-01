import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { defineConfig, transformWithOxc } from 'vite';
import react from '@vitejs/plugin-react';
import { cloudflare } from '@cloudflare/vite-plugin';

// Emit precache-manifest.json after Vite build so the PWA service worker
// precaches all hashed JS/CSS/icon bundles for instant offline app boot.
function pwaPrecacheManifestPlugin() {
  let outDir = 'build';
  return {
    name: 'pwa-precache-manifest',
    apply: 'build',
    configResolved(config) {
      outDir = config.build?.outDir || 'build';
    },
    writeBundle(options, bundle) {
      if (this.environment?.config?.consumer && this.environment.config.consumer !== 'client') {
        return;
      }
      const targetDir = options.dir ? path.resolve(options.dir) : path.resolve(outDir);
      const assets = new Set([
        '/',
        '/manifest.json',
        '/favicon.ico',
        '/icons/icon-192.png',
        '/icons/icon-512.png',
        '/icons/icon-maskable-192.png',
        '/icons/icon-maskable-512.png',
        '/icons/apple-touch-icon.png',
        '/icons/favicon-32x32.png',
        '/icons/favicon-16x16.png',
      ]);

      Object.keys(bundle || {}).forEach((fileName) => {
        if (fileName.endsWith('.map')) return;
        if (fileName === 'index.html' || fileName === 'service-worker.js' || fileName === 'precache-manifest.json') return;
        // Precache core app shell code, stylesheets, fonts, and SVGs; large marketing photos are cached on demand
        if (/\.(js|mjs|css|svg|ico|woff2?|ttf)$/i.test(fileName)) {
          assets.add(`/${fileName.replace(/^\/+/, '')}`);
        }
      });

      const sortedAssets = Array.from(assets).sort();
      const hash = crypto
        .createHash('sha256')
        .update(sortedAssets.join('|'))
        .digest('hex')
        .slice(0, 12);

      const manifestPayload = {
        version: hash,
        generatedAt: new Date().toISOString(),
        assets: sortedAssets,
      };

      fs.writeFileSync(
        path.join(targetDir, 'precache-manifest.json'),
        JSON.stringify(manifestPayload, null, 2),
        'utf8'
      );
    },
  };
}

// Allow JSX syntax inside existing .js source files (CRA convention) under Vite 8 / Rolldown.
function jsAsJsxPlugin() {
  let resolvedConfig;
  return {
    name: 'treat-js-files-as-jsx',
    enforce: 'pre',
    configResolved(config) {
      resolvedConfig = config;
    },
    async transform(code, id) {
      const cleanId = id.split('?')[0].replace(/\\/g, '/');
      if (!/\/src\/.*\.js$/.test(cleanId)) {
        return null;
      }
      const isServe = resolvedConfig.command === 'serve' && resolvedConfig.mode !== 'test';
      const isClient = this.environment?.config?.consumer === 'client';
      const result = await transformWithOxc(code, id, {
        lang: 'jsx',
        jsx: {
          runtime: 'automatic',
          development: isServe,
          refresh: isServe && isClient,
        },
      });
      return {
        code: result.code,
        map: result.map,
        moduleType: 'js',
      };
    },
  };
}

export default defineConfig({
  plugins: [
    jsAsJsxPlugin(),
    react({
      include: /\.(js|jsx|ts|tsx)$/,
    }),
    pwaPrecacheManifestPlugin(),
    ...(process.env.VITEST ? [] : [cloudflare()]),
  ],
  envPrefix: ['VITE_', 'REACT_APP_'],
  optimizeDeps: {
    rolldownOptions: {
      moduleTypes: {
        '.js': 'jsx',
      },
    },
  },
  server: {
    port: 3000,
  },
  preview: {
    port: 3000,
  },
  build: {
    outDir: 'build',
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/setupTests.js',
  },
});
