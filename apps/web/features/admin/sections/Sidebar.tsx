import Link from 'next/link';
import {
  MAX_MOBILE_TABS,
  type GameCatalogConfig,
  type GameCatalogId,
  type LobbyNavConfig,
  type LobbyNavId,
  type MobileTabBarConfig,
  type MobileTabId,
} from '@poker/protocol';
import { Button } from '@/components/ui/Button';
import { GAMES } from '@/lib/gamesCatalog';
import { LOBBY_NAV_ITEMS, MOBILE_TAB_CANDIDATES } from '@/lib/lobbyNav';
import { ADMIN_SAVE_BTN, AdminList, AdminListRow, SaveBar, Section, Subhead } from '../ui';

const ROW_HINTS: Partial<Record<LobbyNavId, string>> = {
  host: '/play',
  join: '/play?mode=join',
  messages: '/messages — private chats with friends',
  chat: '/chat — also the floating chat button and the bot chat API',
  solo: '/solo and /offline',
  games: '/games — the Games page and the Games tab',
  analysis: '/analysis — per-street win chances for finished hands',
  learn: '/learn',
};

export function SidebarSection({
  items,
  games,
  mobileTabs,
  busy,
  busyKey,
  onMove,
  onToggle,
  onToggleGame,
  onToggleMobileTab,
  onMoveMobileTab,
  onReset,
  onSave,
}: {
  items: LobbyNavConfig;
  games: GameCatalogConfig;
  mobileTabs: MobileTabBarConfig;
  busy: boolean;
  busyKey: string | null;
  onMove: (index: number, delta: -1 | 1) => void;
  onToggle: (id: LobbyNavId, visible: boolean) => void;
  onToggleGame: (id: GameCatalogId, visible: boolean) => void;
  onToggleMobileTab: (id: MobileTabId, inBar: boolean) => void;
  onMoveMobileTab: (id: MobileTabId, delta: -1 | 1) => void;
  onReset: () => void;
  onSave: (e: React.FormEvent) => void;
}) {
  const navVisible = (id: LobbyNavId) => items.find((i) => i.id === id)?.visible ?? false;
  /** A tab only renders while its sidebar link is visible (hidden pages 404). */
  const tabAvailable = (id: MobileTabId): boolean => {
    if (id === 'play') return navVisible('host') || navVisible('join');
    if (id === 'offline') return navVisible('solo');
    return navVisible(id as LobbyNavId);
  };
  const mobileCandidates = [
    ...mobileTabs
      .map((id) => MOBILE_TAB_CANDIDATES.find((c) => c.id === id))
      .filter((c) => c != null),
    ...MOBILE_TAB_CANDIDATES.filter((c) => !mobileTabs.includes(c.id)),
  ];
  const barFull = mobileTabs.length >= MAX_MOBILE_TABS;

  return (
    <Section
      title="Sidebar"
      description="Show or hide lobby links and individual games, and choose the shortcuts in the mobile bottom bar. Hidden links and games return a 404 for players. Admins still see them under Testing in the sidebar on dev and can open those pages there. Changes reach the site within about a minute."
    >
      <form onSubmit={onSave} className="space-y-6">
        <div className="space-y-3">
          <Subhead>Sidebar</Subhead>
        <AdminList>
          {items.map((item, index) => {
            const entry = LOBBY_NAV_ITEMS[item.id];
            const hint = ROW_HINTS[item.id] ?? entry.href;
            return (
              <AdminListRow key={item.id} className="flex-wrap gap-3 py-3">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm text-primary">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-sidebar"
                    checked={item.visible}
                    onChange={(e) => onToggle(item.id, e.target.checked)}
                    aria-label={`Show ${entry.label}`}
                  />
                  <span className="min-w-0">
                    <span className="font-medium">{entry.label}</span>
                    <span className="mt-0.5 block text-xs text-muted">{hint}</span>
                  </span>
                </label>
                <span
                  className={`text-xs font-medium ${item.visible ? 'text-positive' : 'text-muted'}`}
                >
                  {item.visible ? 'Visible' : 'Hidden from players'}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={busy || index === 0}
                    onClick={() => onMove(index, -1)}
                    aria-label={`Move ${entry.label} up`}
                    title="Move up"
                  >
                    ↑
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={busy || index === items.length - 1}
                    onClick={() => onMove(index, 1)}
                    aria-label={`Move ${entry.label} down`}
                    title="Move down"
                  >
                    ↓
                  </Button>
                </div>
              </AdminListRow>
            );
          })}
        </AdminList>
        </div>

        <div className="space-y-3">
          <Subhead>Mobile bottom bar</Subhead>
          <p className="text-sm text-muted">
            Home is always first and Profile (or Sign in) always last on phones. Pick up to{' '}
            {MAX_MOBILE_TABS} shortcuts between them and order them here; everything else stays
            in the More sheet.
          </p>
          <AdminList>
            {mobileCandidates.map((candidate) => {
              const tabIndex = mobileTabs.indexOf(candidate.id);
              const inBar = tabIndex >= 0;
              const available = tabAvailable(candidate.id);
              return (
                <AdminListRow key={candidate.id} className="flex-wrap gap-3 py-3">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm text-primary">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-sidebar"
                      checked={inBar}
                      disabled={busy || (!inBar && barFull)}
                      onChange={(e) => onToggleMobileTab(candidate.id, e.target.checked)}
                      aria-label={`Show ${candidate.label} in the mobile bottom bar`}
                    />
                    <span className="min-w-0">
                      <span className="font-medium">{candidate.label}</span>
                      <span className="mt-0.5 block text-xs text-muted">{candidate.href}</span>
                    </span>
                  </label>
                  <span className={`text-xs font-medium ${inBar && available ? 'text-positive' : 'text-muted'}`}>
                    {inBar
                      ? available
                        ? `In bar · slot ${tabIndex + 2} of ${mobileTabs.length + 2}`
                        : 'In bar · hidden above, so not shown yet'
                      : barFull
                        ? 'Bar is full'
                        : 'In More sheet'}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={busy || !inBar || tabIndex === 0}
                      onClick={() => onMoveMobileTab(candidate.id, -1)}
                      aria-label={`Move ${candidate.label} left in the mobile bottom bar`}
                      title="Move left"
                    >
                      ↑
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={busy || !inBar || tabIndex === mobileTabs.length - 1}
                      onClick={() => onMoveMobileTab(candidate.id, 1)}
                      aria-label={`Move ${candidate.label} right in the mobile bottom bar`}
                      title="Move right"
                    >
                      ↓
                    </Button>
                  </div>
                </AdminListRow>
              );
            })}
          </AdminList>
        </div>

        <div className="space-y-3">
          <Subhead>Games</Subhead>
          <AdminList>
            {GAMES.map((game) => {
              const item = games.find((g) => g.id === game.id);
              const visible = item?.visible !== false;
              return (
                <AdminListRow key={game.id} className="flex-wrap gap-3 py-3">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm text-primary">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-sidebar"
                      checked={visible}
                      onChange={(e) => onToggleGame(game.id, e.target.checked)}
                      aria-label={`Show ${game.title}`}
                    />
                    <span className="min-w-0">
                      <span className="font-medium">{game.title}</span>
                      <span className="mt-0.5 block text-xs text-muted">{game.href}</span>
                    </span>
                  </label>
                  <span className={`text-xs font-medium ${visible ? 'text-positive' : 'text-muted'}`}>
                    {visible ? 'Visible' : 'Hidden from players'}
                  </span>
                </AdminListRow>
              );
            })}
          </AdminList>
        </div>

        <SaveBar
          hint={
            <>
              Preview at{' '}
              <Link href="/" target="_blank" className="link-sidebar">
                the lobby
              </Link>{' '}
              after saving.
            </>
          }
        >
          <Button type="button" variant="ghost" disabled={busy} onClick={onReset}>
            Reset to default
          </Button>
          <Button type="submit" disabled={busy} className={ADMIN_SAVE_BTN}>
            {busyKey === 'lobby-nav' ? 'Saving…' : 'Save sidebar'}
          </Button>
        </SaveBar>
      </form>
    </Section>
  );
}
