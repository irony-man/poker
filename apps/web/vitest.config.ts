import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': root,
    },
  },
  test: {
    include: ['lib/**/*.test.ts', 'features/**/*.test.ts'],
    environment: 'node',
    env: { NEXT_PUBLIC_SITE_URL: 'https://pokr.site', SITE_ENV: 'production' },
  },
});
