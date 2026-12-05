import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { ShellIcon } from "@/components/ShellIcon";
import { Button } from "@/components/ui/Button";
import type { FriendProfile } from "@/lib/api";
import { publicProfileHref } from "@/lib/publicProfile";
import { ChallengeIcon } from "./icons";

export function FriendList({
  friends,
  busy,
  disabled,
  onlineOnly = false,
  onRemoveFriend,
  onChallenge,
  onMessage,
}: {
  friends: FriendProfile[];
  busy: string | null;
  disabled: boolean;
  onlineOnly?: boolean;
  onRemoveFriend: (friend: FriendProfile) => void;
  onChallenge: (friendUserId: string) => void;
  onMessage?: (friendUserId: string) => void;
}) {
  if (friends.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line px-4 py-8 text-center">
        <p className="text-sm font-semibold text-primary">No friends yet</p>
        <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">
          Search for an exact username, or send a friend link. Once they accept, you can message them, challenge them, or add them to a group.
        </p>
      </div>
    );
  }

  const online = friends.filter((f) => f.online === true);
  const offline = friends.filter((f) => f.online === false);
  const unknown = friends.filter((f) => f.online == null);
  const shownOnline = onlineOnly ? online : online;
  const shownOffline = onlineOnly ? [] : offline;
  const shownUnknown = onlineOnly ? [] : unknown;
  const visibleCount = shownOnline.length + shownOffline.length + shownUnknown.length;

  if (visibleCount === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line px-4 py-8 text-center">
        <p className="text-sm font-semibold text-primary">Nobody online right now</p>
        <p className="mt-1 text-xs text-muted">Turn off Online only to see the rest of your list.</p>
      </div>
    );
  }

  const labeled = online.length > 0 || offline.length > 0;

  return (
    <div className="flex flex-col gap-2">
      {labeled && shownOnline.length > 0 ? <SectionLabel>Online · {shownOnline.length}</SectionLabel> : null}
      <FriendRows
        friends={shownOnline}
        busy={busy}
        disabled={disabled}
        onRemoveFriend={onRemoveFriend}
        onChallenge={onChallenge}
        onMessage={onMessage}
      />
      {labeled && shownOffline.length > 0 ? <SectionLabel>Offline · {shownOffline.length}</SectionLabel> : null}
      <FriendRows
        friends={shownOffline}
        busy={busy}
        disabled={disabled}
        onRemoveFriend={onRemoveFriend}
        onChallenge={onChallenge}
        onMessage={onMessage}
      />
      {shownUnknown.length > 0 ? (
        <FriendRows
          friends={shownUnknown}
          busy={busy}
          disabled={disabled}
          onRemoveFriend={onRemoveFriend}
          onChallenge={onChallenge}
          onMessage={onMessage}
        />
      ) : null}
    </div>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="px-1 pt-2 text-xs font-bold uppercase tracking-wide text-caption">{children}</p>;
}

function FriendRows({
  friends,
  busy,
  disabled,
  onRemoveFriend,
  onChallenge,
  onMessage,
}: {
  friends: FriendProfile[];
  busy: string | null;
  disabled: boolean;
  onRemoveFriend: (friend: FriendProfile) => void;
  onChallenge: (friendUserId: string) => void;
  onMessage?: (friendUserId: string) => void;
}) {
  const [menuFor, setMenuFor] = useState<string | null>(null);
  if (friends.length === 0) return null;
  return (
    <ul className="divide-y divide-line">
      {friends.map((f) => (
        <FriendRow
          key={f.userId}
          friend={f}
          busy={busy}
          disabled={disabled}
          menuOpen={menuFor === f.userId}
          onToggleMenu={() => setMenuFor((id) => (id === f.userId ? null : f.userId))}
          onCloseMenu={() => setMenuFor(null)}
          onRemoveFriend={onRemoveFriend}
          onChallenge={onChallenge}
          onMessage={onMessage}
        />
      ))}
    </ul>
  );
}

function FriendRow({
  friend,
  busy,
  disabled,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onRemoveFriend,
  onChallenge,
  onMessage,
}: {
  friend: FriendProfile;
  busy: string | null;
  disabled: boolean;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onRemoveFriend: (friend: FriendProfile) => void;
  onChallenge: (friendUserId: string) => void;
  onMessage?: (friendUserId: string) => void;
}) {
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement>(null);
  const handle = friend.username ?? friend.name;
  const removing = busy === `remove-${friend.userId}`;
  const challenging = busy === `challenge-${friend.userId}`;
  const status =
    friend.online === true ? "Online" : friend.online === false ? "Offline" : null;

  useEffect(() => {
    if (!menuOpen) return;
    function onDoc(e: MouseEvent) {
      if (!menuRef.current?.contains(e.target as Node)) onCloseMenu();
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [menuOpen, onCloseMenu]);

  return (
    <li className="flex items-center gap-3 py-3">
      <Link
        href={publicProfileHref(handle)}
        className="relative shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-sidebar/40"
        title={`View ${handle}`}
      >
        <PlayerAvatar userId={friend.userId} avatarId={friend.avatarId} avatarUrl={friend.avatarUrl} size={44} title={friend.name} />
        {friend.online != null ? (
          <span
            className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-panel ${friend.online ? "bg-positive" : "bg-caption"}`}
            title={friend.online ? "Online" : "Offline"}
            aria-hidden
          />
        ) : null}
      </Link>
      <Link href={publicProfileHref(handle)} className="min-w-0 flex-1 outline-none focus-visible:underline">
        <span className="block truncate text-[15px] font-semibold text-primary hover:underline">{friend.name}</span>
        {status ? (
          <span className={`block truncate text-xs ${friend.online ? "font-semibold text-positive" : "text-muted"}`}>{status}</span>
        ) : null}
      </Link>
      <Button
        variant="ghost"
        size="sm"
        disabled={disabled || removing}
        onClick={() => {
          if (onMessage) onMessage(friend.userId);
          else router.push(`/messages/${encodeURIComponent(friend.userId)}`);
        }}
        aria-label={`Message ${friend.name}`}
        title={`Message ${friend.name}`}
        className="inline-flex shrink-0 items-center gap-1.5"
      >
        <ShellIcon name="chat" size={14} />
        <span className="hidden sm:inline">Message</span>
      </Button>
      <Button
        variant="primary"
        size="sm"
        disabled={disabled || challenging || removing}
        onClick={() => onChallenge(friend.userId)}
        aria-label={`Challenge ${friend.name} to heads-up`}
        title={`Challenge ${friend.name} to heads-up`}
        className="inline-flex shrink-0 items-center gap-1.5"
      >
        <ChallengeIcon className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{challenging ? "Starting…" : "Challenge"}</span>
      </Button>
      <div className="relative shrink-0" ref={menuRef}>
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={`More actions for ${friend.name}`}
          disabled={disabled}
          onClick={onToggleMenu}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line text-primary hover:bg-raised disabled:opacity-40"
        >
          <DotsIcon />
        </button>
        {menuOpen ? (
          <div role="menu" className="absolute right-0 top-11 z-20 min-w-36 rounded-xl border border-line bg-panel p-1 shadow-elev-sm">
            <button
              type="button"
              role="menuitem"
              disabled={disabled || removing || challenging}
              onClick={() => {
                onCloseMenu();
                onRemoveFriend(friend);
              }}
              className="w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-danger hover:bg-danger/10 disabled:opacity-40"
            >
              {removing ? "Removing…" : "Remove"}
            </button>
          </div>
        ) : null}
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
