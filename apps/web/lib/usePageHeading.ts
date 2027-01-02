import type { SiteChromePage, SiteChromePageKey } from '@poker/protocol';
import { pageHeading } from '@/lib/siteChrome';

/** Page H1 and supporting line from `config/site-chrome.json`. */
export function usePageHeading(key: SiteChromePageKey): SiteChromePage {
  return pageHeading(key);
}
