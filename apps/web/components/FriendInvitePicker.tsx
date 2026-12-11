"use client";
import { Button } from '@/components/ui';

import { useEffect, useMemo, useState } from "react";
import { LoadingScreen } from "@/components/LoadingScreen";
import { useOnlineFriends } from "@/components/OnlineFriends";
import { choiceOptionClass } from "@/components/ui/choiceStyles";
import { FriendToggleRow } from "@/features/friends/rows";
import {
  FriendSearchField,
  NoFriendMatches,
  matchesFriendQuery,
  normalizeQuery,
} from "@/features/friends/search";
import type { FriendGroup } from "@/lib/api";
import { useSession } from "@/lib/store";

const SOCIAL_LOAD_TIMEOUT_MS = 10_000;

/** Multi-select friends list for hosting tables / contests (live via social_sync). */
export function FriendInvitePicker({
  sessionToken,
  selectedIds,
  onChange,
  disabled,
  maxSelect = 8,
  excludeUserIds = [],
  title,
  help,
  previewLimit,
  showSelectOnline = true,
}: {
  sessionToken: string | null;
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  maxSelect?: number;
  /** Hide users already at the table / contest. */
  excludeUserIds?: string[];
  title?: string;
  help?: string;
  /** When set, show this many rows plus “See all” instead of a short scrolling list. */
  previewLimit?: number;
  /** Table lobby (70a) hides this; other hosts can keep it. */
  showSelectOnline?: boolean;
}) {
  const social = useSession((s) => s.social);
  const socialLoaded = useSession((s) => s.socialLoaded);
  const { refreshSocial } = useOnlineFriends();
  const friends = social?.friends ?? [];
  const groups = social?.groups ?? [];
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [listExpanded, setListExpanded] = useState(false);
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  // Stop spinning if neither WS social_sync nor REST bootstrap filled the store.
  useEffect(() => {
    if (!sessionToken || socialLoaded) {
      setLoadTimedOut(false);
      return;
    }
    setLoadTimedOut(false);
    const t = setTimeout(() => setLoadTimedOut(true), SOCIAL_LOAD_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [sessionToken, socialLoaded, loadAttempt]);

  const loading = Boolean(
    sessionToken && !socialLoaded && (retrying || !loadTimedOut),
  );

  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const excluded = useMemo(() => new Set(excludeUserIds), [excludeUserIds]);

  const onlineFriends = useMemo(
    () => friends.filter((f) => !excluded.has(f.userId) && f.online),
    [friends, excluded],
  );

  const invitableCount = useMemo(
    () => friends.filter((f) => !excluded.has(f.userId)).length,
    [friends, excluded],
  );

  const q = normalizeQuery(query);
  useEffect(() => {
    setListExpanded(false);
  }, [q, onlineOnly]);
  const availableFriends = useMemo(
    () =>
      friends.filter(
        (f) => !excluded.has(f.userId) && (!onlineOnly || f.online),
      ),
    [friends, excluded, onlineOnly],
  );

  const visibleFriends = useMemo(() => {
    const list = q
      ? availableFriends.filter((f) => matchesFriendQuery(f, q))
      : availableFriends;
    return [...list].sort((a, b) => {
      const oa = a.online ? 1 : 0;
      const ob = b.online ? 1 : 0;
      if (oa !== ob) return ob - oa;
      return a.name.localeCompare(b.name);
    });
  }, [availableFriends, q]);

  // Drop selections that became excluded (joined).
  useEffect(() => {
    if (selectedIds.length === 0 || excluded.size === 0) return;
    const next = selectedIds.filter((id) => !excluded.has(id));
    if (next.length !== selectedIds.length) onChange(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-filter when exclusion/selection set changes
  }, [excluded, selectedIds]);

  function toggle(id: string) {
    if (disabled || excluded.has(id)) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else if (next.size < maxSelect) next.add(id);
    onChange([...next]);
  }

  function selectGroup(group: FriendGroup) {
    if (disabled) return;
    const memberIds = group.members
      .map((m) => m.userId)
      .filter(
        (id) => friends.some((f) => f.userId === id) && !excluded.has(id),
      );
    const next = new Set(selected);
    for (const id of memberIds) {
      if (next.size >= maxSelect) break;
      next.add(id);
    }
    onChange([...next]);
  }

  function selectOnline() {
    if (disabled) return;
    const next = new Set(selected);
    for (const f of onlineFriends) {
      if (next.size >= maxSelect) break;
      next.add(f.userId);
    }
    onChange([...next]);
  }

  if (!sessionToken) {
    return (
      <div className="surface-empty py-3">
        <p className="hud-label">{title}</p>
        <p className="mt-1 text-xs text-muted">Sign in to invite friends.</p>
      </div>
    );
  }

  return (
    <div className="min-w-0">
      {title ? (
        <div className="flex items-baseline justify-between gap-2">
          <span className="hud-label">{title}</span>
        </div>
      ) : null}
      {help !== "" ? (
        <p className="field-help mt-1.5">
          {help ??
            "Selected friends get a notification to join. Optional — you can also share the code."}
        </p>
      ) : null}

      {invitableCount > 0 ? (
        <FriendSearchField value={query} onChange={setQuery} className="mt-3" />
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button variant="unstyled"
          type="button"
          role="switch"
          aria-checked={onlineOnly}
          disabled={disabled}
          onClick={() => setOnlineOnly((v) => !v)}
          className={choiceOptionClass("chip", onlineOnly)}
        >
          Online only
          {onlineFriends.length > 0 ? (
            <span className="ml-1 tabular-nums opacity-80">
              · {onlineFriends.length}
            </span>
          ) : null}
        </Button>
        {showSelectOnline && onlineFriends.length > 0 ? (
          <Button variant="unstyled"
            type="button"
            disabled={disabled || selectedIds.length >= maxSelect}
            onClick={selectOnline}
            className={choiceOptionClass("chip", false)}
          >
            Select online
          </Button>
        ) : null}
      </div>

      {groups.length > 0 && !onlineOnly && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {groups.map((g) => (
            <Button variant="unstyled"
              key={g.id}
              type="button"
              disabled={disabled}
              onClick={() => selectGroup(g)}
              className={choiceOptionClass("chip", false)}
              title={`Select friends in ${g.name}`}
            >
              {g.name}
            </Button>
          ))}
        </div>
      )}

      {loading && friends.length === 0 ? (
        <LoadingScreen compact label="Loading friends…" className="!py-3" />
      ) : loadTimedOut && !socialLoaded && friends.length === 0 ? (
        <div className="surface-empty mt-2.5 space-y-2 text-xs text-muted">
          <p>Couldn’t load friends. Check your connection and try again.</p>
          <Button variant="unstyled"
            type="button"
            disabled={disabled || retrying}
            className={choiceOptionClass("chip", false)}
            onClick={() => {
              setRetrying(true);
              setLoadAttempt((n) => n + 1);
              void refreshSocial().finally(() => setRetrying(false));
            }}
          >
            {retrying ? "Retrying…" : "Retry"}
          </Button>
        </div>
      ) : visibleFriends.length === 0 && q && availableFriends.length > 0 ? (
        <div className="mt-2.5">
          <NoFriendMatches query={query} onClear={() => setQuery("")} />
        </div>
      ) : visibleFriends.length === 0 ? (
        <p className="surface-empty mt-2.5 text-xs text-muted">
          {friends.length === 0
            ? "No friends yet. Add people from Friends, then invite them here."
            : onlineOnly
              ? "No online friends right now. Turn off “Online only” to invite anyone on your list."
              : "Everyone on your list already joined."}
        </p>
      ) : (
        <>
        <ul
          className={
            previewLimit
              ? "mt-2.5 space-y-1 pr-0.5"
              : "mt-2.5 max-h-44 space-y-1 overflow-y-auto overscroll-contain pr-2"
          }
          aria-label={title ?? "Friends to invite"}
        >
          {(previewLimit && !listExpanded
            ? visibleFriends.slice(0, previewLimit)
            : visibleFriends
          ).map((f) => {
            const isOn = selected.has(f.userId);
            const atCap = !isOn && selectedIds.length >= maxSelect;
            return (
              <li key={f.userId}>
                <FriendToggleRow
                  friend={f}
                  selected={isOn}
                  disabled={disabled || atCap}
                  showOnline
                  onToggle={() => toggle(f.userId)}
                />
              </li>
            );
          })}
        </ul>
        {previewLimit && !listExpanded && visibleFriends.length > previewLimit ? (
          <Button variant="unstyled"
            type="button"
            className="tl-invite-see-all"
            onClick={() => setListExpanded(true)}
          >
            See all · {visibleFriends.length - previewLimit} more
          </Button>
        ) : null}
        </>
      )}
    </div>
  );
}
