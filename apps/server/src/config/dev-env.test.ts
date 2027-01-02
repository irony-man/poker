import { describe, expect, it } from 'vitest';
import { isDevServer } from './dev-env.js';

describe('isDevServer', () => {
  it('returns true when NODE_ENV is not production', () => {
    expect(isDevServer({ NODE_ENV: 'development' })).toBe(true);
    expect(isDevServer({ NODE_ENV: 'test' })).toBe(true);
    expect(isDevServer({})).toBe(true);
  });

  it('returns true in production build when PUBLIC_WEB_URL or WEB_ORIGIN is dev.* or localhost', () => {
    expect(isDevServer({ NODE_ENV: 'production', PUBLIC_WEB_URL: 'https://dev.pokr.site' })).toBe(true);
    expect(isDevServer({ NODE_ENV: 'production', WEB_ORIGIN: 'https://dev.pokr.site,https://admin.dev.pokr.site' })).toBe(true);
    expect(isDevServer({ NODE_ENV: 'production', PUBLIC_WEB_URL: 'http://localhost:3000' })).toBe(true);
    expect(isDevServer({ NODE_ENV: 'production', PUBLIC_WEB_URL: 'http://127.0.0.1:3000' })).toBe(true);
  });

  it('returns false on production host', () => {
    expect(isDevServer({ NODE_ENV: 'production', PUBLIC_WEB_URL: 'https://pokr.site' })).toBe(false);
    expect(isDevServer({ NODE_ENV: 'production', WEB_ORIGIN: 'https://pokr.site,https://www.pokr.site' })).toBe(false);
    expect(isDevServer({ NODE_ENV: 'production' })).toBe(false);
  });
});
