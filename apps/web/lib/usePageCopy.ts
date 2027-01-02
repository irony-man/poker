'use client';

import { useEffect, useState } from 'react';
import type { SiteChromePageKey } from '@poker/protocol';
import { fetchPublicSite, type PagesByTheme, type PagesCopy } from '@/lib/api';
import {
  DEFAULT_PAGES_COPY,
  type PageCopy,
  type PageCopyKey,
} from '@/lib/pageCopy';
import { pickPagesForTheme } from '@/lib/themeCopy';
import { useUiTheme } from '@/lib/useUiTheme';
import { usePageHeading } from '@/lib/usePageHeading';

const CHROME_KEY: Partial<Record<PageCopyKey, SiteChromePageKey>> = {
  host: 'host',
  join: 'join',
  public: 'public',
  contests: 'contests',
  friends: 'friends',
  solo: 'solo',
  chat: 'chat',
  arcade: 'games',
  ludo: 'ludo',
  snakes: 'snakes',
  memory: 'memory',
  courtpiece: 'courtpiece',
  signIn: 'signIn',
  signUp: 'signUp',
};

/**
 * Loads title/subtitle for a lobby page from site chrome JSON.
 * Images still come from /api/site. Renders JSON copy immediately.
 */
export function usePageCopy(key: PageCopyKey): PageCopy {
  const uiTheme = useUiTheme();
  const [pagesByTheme, setPagesByTheme] = useState<Partial<PagesByTheme> | undefined>();
  const [pages, setPages] = useState<PagesCopy | undefined>();
  const chromeKey = CHROME_KEY[key];
  const chrome = usePageHeading(chromeKey ?? 'host');

  useEffect(() => {
    let cancelled = false;
    void fetchPublicSite()
      .then((data) => {
        if (cancelled) return;
        setPagesByTheme(data.pagesByTheme);
        setPages(data.pages);
      })
      .catch(() => {
        /* keep defaults */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const bag = pickPagesForTheme(pagesByTheme, pages, uiTheme);
  const defaults = DEFAULT_PAGES_COPY[key];
  const next = bag?.[key];
  const title = chromeKey
    ? chrome.heading.replace(/\n/g, ' ')
    : next?.title || defaults.title;
  const subtitle = chromeKey ? chrome.subtitle : next?.subtitle || defaults.subtitle;
  return {
    title,
    subtitle,
    image: next?.image || defaults.image,
    imageAlt: next?.imageAlt || defaults.imageAlt,
  };
}
