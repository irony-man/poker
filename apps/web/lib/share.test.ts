import { afterEach, describe, expect, it, vi } from 'vitest';
import { canNativeShare, canNativeShareFiles, copyLink, shareFile, shareOrCopy } from './share';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('share helpers', () => {
  it('detects missing native share', () => {
    vi.stubGlobal('navigator', {});
    expect(canNativeShare()).toBe(false);
    expect(canNativeShareFiles()).toBe(false);
  });

  it('shares a file when canShare accepts it', async () => {
    const share = vi.fn(async () => undefined);
    const canShare = vi.fn(() => true);
    vi.stubGlobal('navigator', { share, canShare });
    const file = new File(['png'], 'recap.png', { type: 'image/png' });
    await expect(shareFile({ file, title: 'POKR Recap' })).resolves.toBe('shared');
    expect(share).toHaveBeenCalled();
  });

  it('returns unsupported when files cannot be shared', async () => {
    const share = vi.fn(async () => undefined);
    const canShare = vi.fn(() => false);
    vi.stubGlobal('navigator', { share, canShare });
    const file = new File(['png'], 'recap.png', { type: 'image/png' });
    await expect(shareFile({ file })).resolves.toBe('unsupported');
    expect(share).not.toHaveBeenCalled();
  });

  it('treats NotAllowedError as unsupported so callers can fall back', async () => {
    const share = vi.fn(async () => {
      throw new DOMException('denied', 'NotAllowedError');
    });
    const canShare = vi.fn(() => true);
    vi.stubGlobal('navigator', { share, canShare });
    const file = new File(['png'], 'recap.png', { type: 'image/png' });
    await expect(shareFile({ file })).resolves.toBe('unsupported');
  });

  it('copies the link when native share is unavailable', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await expect(
      shareOrCopy({ url: 'https://pokr.site/u/a/recap/2025', text: 'Recap' }),
    ).resolves.toBe('copied');
    expect(writeText).toHaveBeenCalledWith('Recap\nhttps://pokr.site/u/a/recap/2025');
  });

  it('copyLink writes the clipboard without opening a share sheet', async () => {
    const writeText = vi.fn(async () => undefined);
    const share = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText }, share });
    await expect(copyLink({ url: 'https://pokr.site/u/a/recap/2025', text: 'Recap' })).resolves.toBe(
      'copied',
    );
    expect(writeText).toHaveBeenCalled();
    expect(share).not.toHaveBeenCalled();
  });
});
