import { describe, expect, it } from 'vitest';
import { isStandaloneWindow, resolveSafeTopPx } from './iosViewport';

describe('resolveSafeTopPx', () => {
  it('keeps the reported inset in a normal browser tab', () => {
    expect(
      resolveSafeTopPx({
        standalone: false,
        safeTop: 59,
        screenHeight: 874,
        innerHeight: 800,
      }),
    ).toBe(59);
  });

  it('pads the status-bar inset when a Home Screen app is edge-to-edge', () => {
    expect(
      resolveSafeTopPx({
        standalone: true,
        safeTop: 59,
        screenHeight: 874,
        innerHeight: 874,
      }),
    ).toBe(59);
  });

  it('does not pad again when iOS already letterboxed the web view', () => {
    expect(
      resolveSafeTopPx({
        standalone: true,
        safeTop: 59,
        screenHeight: 874,
        innerHeight: 815,
      }),
    ).toBe(0);
  });

  it('leaves a zero inset unchanged', () => {
    expect(
      resolveSafeTopPx({
        standalone: true,
        safeTop: 0,
        screenHeight: 874,
        innerHeight: 815,
      }),
    ).toBe(0);
  });
});

describe('isStandaloneWindow', () => {
  it('honors navigator.standalone used by iOS Home Screen apps', () => {
    expect(isStandaloneWindow({ standalone: true })).toBe(true);
  });

  it('falls back to the display-mode media query', () => {
    expect(
      isStandaloneWindow({}, (query) => ({
        matches: query === '(display-mode: standalone)',
      })),
    ).toBe(true);
  });
});
