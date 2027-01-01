import { defineConfig, bindings } from 'cf/config';
import * as entrypoint from './worker/index.js' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'catalog-plus-frontend',
    compatibilityDate: '2026-12-16',
    entrypoint,
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*', '/sanctum/*', '/storage/*'],
    },
    env: {
      API_UPSTREAM_URL: bindings.text('https://backend-production-2984.up.railway.app'),
    },
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
  },
});
