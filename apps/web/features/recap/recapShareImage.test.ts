import { describe, expect, it } from 'vitest';
import { recapShareImageFilename } from './recapShareImage';

describe('recapShareImage', () => {
  it('builds a safe download filename', () => {
    expect(recapShareImageFilename('shivam', 2025)).toBe('pokr-recap-shivam-2025.png');
    expect(recapShareImageFilename('cool player!', 2026)).toBe('pokr-recap-cool-player-2026.png');
    expect(recapShareImageFilename('shivam', 2025, 'volume')).toBe('pokr-recap-shivam-2025-volume.png');
  });
});
