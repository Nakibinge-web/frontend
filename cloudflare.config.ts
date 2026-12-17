import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'catalog-plus-frontend',
    compatibilityDate: '2026-12-16',
    assets: {
      notFoundHandling: 'single-page-application',
    },
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
  },
});
