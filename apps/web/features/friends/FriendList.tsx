import Link from "next/link";
import { useRef, useState } from "react";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { AnchoredMenu } from "@/components/ui/AnchoredMenu";
import { Button } from "@/components/ui/Button";
import type { FriendProfile } from "@/lib/api";
import { publicProfileHref } from "@/lib/publicProfile";

export function friendStatusLabel(friend: FriendProfile): string | null {
  if (friend.playing?.tableId) {
    return friend.playing.name ? `At ${friend.playing.name}` : "At table";
  }
  if (friend.online === true) return "In lobby";
  if (friend.online === false) return "Offline";
  return null;
}

export function FriendList({
  friends,
  busy,
  disabled,
  onlineOnly = false,
  onRemoveFriend,
  onChallenge,
  onGift,
}: {
  friends: FriendProfile[];
  busy: string | null;
  disabled: boolean;
  onlineOnly?: boolean;
  onRemoveFriend: (friend: FriendProfile) => void;
  onChallenge: (friendUserId: string) => void;
  onGift: (friend: FriendProfile) => void;
}) {
  if (friends.length === 0) {
    return (
      <div className="surface-empty-lg">
        <p className="text-sm font-semibold text-primary">No friends yet</p>
        <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">
          Search for an exact username, or send a friend link. Once they accept, you can challenge them or add them to a group.
        </p>
      </div>
    );
  }

  const shown = onlineOnly ? friends.filter((f) => f.online === true) : friends;

  if (shown.length === 0) {
    return (
      <div className="surface-empty-lg">
        <p className="text-sm font-semibold text-primary">Nobody online right now</p>
        <p className="mt-1 text-xs text-muted">Turn off Online only to see the rest of your list.</p>
      </div>
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {shown.map((f) => (
        <FriendCard
          key={f.userId}
          friend={f}
          busy={busy}
          disabled={disabled}
          onRemoveFriend={onRemoveFriend}
          onChallenge={onChallenge}
          onGift={onGift}
        />
      ))}
    </ul>
  );
}

function FriendCard({
  friend,
  busy,
  disabled,
  onRemoveFriend,
  onChallenge,
  onGift,
}: {
  friend: FriendProfile;
  busy: string | null;
  disabled: boolean;
  onRemoveFriend: (friend: FriendProfile) => void;
  onChallenge: (friendUserId: string) => void;
  onGift: (friend: FriendProfile) => void;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const handle = friend.username ?? friend.name;
  const removing = busy === `remove-${friend.userId}`;
  const challenging = busy === `challenge-${friend.userId}`;
  const tableId = friend.playing?.tableId ?? null;
  const status = friendStatusLabel(friend);

  return (
    <li className="flex items-center gap-3 rounded-[20px] border border-line bg-lobby-card px-3.5 py-3 shadow-soft">
      <Link
        href={publicProfileHref(handle)}
        className="relative shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-sidebar/40"
        title={`View ${handle}`}
      >
        <PlayerAvatar userId={friend.userId} avatarId={friend.avatarId} avatarUrl={friend.avatarUrl} size={52} title={friend.name} />
        {friend.online != null ? (
          <span
            className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-lobby-card ${friend.online ? "bg-positive" : "bg-caption"}`}
            title={friend.online ? "Online" : "Offline"}
            aria-hidden
          />
        ) : null}
      </Link>
      <div className="min-w-0 flex-1">
        <Link href={publicProfileHref(handle)} className="block truncate text-[15px] font-bold text-primary hover:underline">
          {friend.name}
        </Link>
        {status ? <p className="truncate text-xs text-muted">{status}</p> : null}
        <div className="mt-2 hidden items-center gap-2 lg:flex">
          {tableId ? (
            <Button href={`/table/${tableId}`} variant="gold" size="sm">
              Join
            </Button>
          ) : (
            <Button
              variant="gold"
              size="sm"
              disabled={disabled || challenging || removing}
              onClick={() => onChallenge(friend.userId)}
            >
              {challenging ? "Starting…" : "Challenge"}
            </Button>
          )}
          <Button href={publicProfileHref(handle)} variant="ghost" size="sm">
            Profile
          </Button>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1 lg:hidden">
        {tableId ? (
          <Button href={`/table/${tableId}`} variant="gold" size="sm">
            Join
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            disabled={disabled || challenging || removing}
            onClick={() => onChallenge(friend.userId)}
          >
            {challenging ? "…" : "Challenge"}
          </Button>
        )}
      </div>
      <div className="relative shrink-0">
        <Button
          variant="iconGhost"
          ref={triggerRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={`More actions for ${friend.name}`}
          disabled={disabled}
          onClick={() => setMenuOpen((v) => !v)}
        >
          <DotsIcon />
        </Button>
        <AnchoredMenu
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          anchorRef={triggerRef}
          align="end"
          className="glass-sheet min-w-36 rounded-xl border border-line p-1 shadow-elev-sm"
        >
          <Button
            href={publicProfileHref(handle)}
            variant="menu"
            role="menuitem"
            onClick={() => setMenuOpen(false)}
            className="lg:hidden"
          >
            Profile
          </Button>
          <Button
            variant="menu"
            type="button"
            role="menuitem"
            disabled={disabled || removing || challenging}
            onClick={() => {
              setMenuOpen(false);
              onGift(friend);
            }}
          >
            Gift Whuffies
          </Button>
          <Button
            variant="menuDanger"
            type="button"
            role="menuitem"
            disabled={disabled || removing || challenging}
            onClick={() => {
              setMenuOpen(false);
              onRemoveFriend(friend);
            }}
          >
            {removing ? "Removing…" : "Remove"}
          </Button>
        </AnchoredMenu>
      </div>
    </li>
  );
}

function DotsIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="5" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="19" cy="12" r="1.5" />
    </svg>
  );
}
