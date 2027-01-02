import Link from 'next/link';
import { JsonLd } from '@/components/JsonLd';
import { SeoGuide } from '@/components/SeoGuide';
import { coercePublicBotGroupLabels } from '@/lib/api/site';
import { buildBotCatalog, fallbackBotGroups } from '@/lib/botCatalog';
import { botCatalogJsonLd } from '@/lib/site';
import { fetchPublicSiteServer } from '@/lib/siteServer';
import { SoloLobby } from './SoloLobby';

export const revalidate = 60;

export default async function SoloPage() {
  const site = await fetchPublicSiteServer(revalidate);
  const groups = site.botGroups?.length ? site.botGroups : fallbackBotGroups();
  const labels = coercePublicBotGroupLabels(site.botGroupLabels);
  const catalog = buildBotCatalog(groups, labels);

  return (
    <>
      <JsonLd data={botCatalogJsonLd(catalog)} />
      <SoloLobby
        initialBots={{ groups, labels }}
        guide={
          <SeoGuide
            sections={[
              {
                heading: 'How free play-money poker practice against bots works',
                body: (
                  <>
                    <p>
                      Solo practice on pokr.site is 100% free. Every hand is played with practice chips, so there is
                      no real money on the table and nothing to buy. You can start as a guest without creating an
                      account, and your wallet balance is never touched.
                    </p>
                    <p>
                      Begin by choosing a table size, from heads-up against a single bot to a full nine-handed
                      game. Then pick a lineup from the bot catalog. Each lineup has its own personality: tight
                      players wait for strong hands, calling stations refuse to fold, and aggressive bots keep
                      raising. The Easy, Medium and Hard levels let you set the pace, while themed lineups recreate
                      familiar tables from poker movies and everyday home games.
                    </p>
                    <p>
                      The game follows the same No-Limit Texas Hold&apos;em rules as our live tables. Use it to test
                      opening ranges, rehearse bet sizing, or simply get comfortable with the flow of a hand. Your
                      session is saved in this browser, so you can step away and resume later.
                    </p>
                    <p>
                      New to poker? Start with{' '}
                      <Link href="/learn" className="link-sidebar font-semibold">
                        Meera&apos;s beginner lessons
                      </Link>
                      . When you are ready for real opponents, move on to{' '}
                      <Link href="/public" className="link-sidebar font-semibold">
                        public tables
                      </Link>{' '}
                      or{' '}
                      <Link href="/contests" className="link-sidebar font-semibold">
                        play-money contests
                      </Link>
                      .
                    </p>
                  </>
                ),
              },
            ]}
          />
        }
      />
    </>
  );
}
