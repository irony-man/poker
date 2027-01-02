'use client';

import { useEffect, useId, useState } from 'react';
import { MAX_FEATURED_TROPHIES, type TrophyShelfItem } from '@poker/protocol';
import { Button, Modal } from '@/components/ui';
import { TrophyBadgeImg } from './TrophyBadgeImg';

export function TrophyPickerModal({
  open,
  trophies,
  selectedIds,
  saving,
  onClose,
  onSave,
}: {
  open: boolean;
  trophies: TrophyShelfItem[];
  selectedIds: string[];
  saving: boolean;
  onClose: () => void;
  onSave: (ids: string[]) => void;
}) {
  const titleId = useId();
  const [draft, setDraft] = useState<string[]>(selectedIds);

  useEffect(() => {
    if (open) setDraft(selectedIds);
  }, [open, selectedIds]);

  const earned = trophies.filter((trophy) => trophy.earned);
  const locked = trophies.filter((trophy) => !trophy.earned);

  function toggle(id: string) {
    setDraft((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= MAX_FEATURED_TROPHIES) return prev;
      return [...prev, id];
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      size="lg"
      overlayClassName="lobby-paper"
      panelClassName="surface-card"
      contentClassName="p-6 sm:p-7"
    >
      <h2 id={titleId} className="font-display text-xl font-bold text-primary">
        Choose top 5 trophies
      </h2>
      <p className="mt-1 text-sm text-muted">
        These show on your profile shelf. Pick up to {MAX_FEATURED_TROPHIES} earned trophies.
      </p>
      <p className="mt-3 text-xs font-semibold text-muted">
        {draft.length} / {MAX_FEATURED_TROPHIES} selected
      </p>

      {earned.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Earn a trophy to feature it on your shelf.</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {earned.map((trophy) => {
            const selected = draft.includes(trophy.id);
            const rank = selected ? draft.indexOf(trophy.id) + 1 : null;
            const blocked = !selected && draft.length >= MAX_FEATURED_TROPHIES;
            return (
              <li key={trophy.id}>
                <Button
                  type="button"
                  variant={selected ? 'choiceCardSelected' : 'choiceCard'}
                  disabled={saving || blocked}
                  aria-pressed={selected}
                  onClick={() => toggle(trophy.id)}
                  className="flex w-full items-center gap-3 px-3 py-3 text-left"
                >
                  <TrophyBadgeImg path={trophy.badgeImage} alt="" className="h-10 w-10 object-contain" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-primary">{trophy.title}</span>
                    <span className="block text-sm text-muted">{trophy.criteria}</span>
                  </span>
                  {rank ? (
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-sidebar text-xs font-bold text-on-chrome">
                      {rank}
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-muted">Add</span>
                  )}
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      {locked.length > 0 ? (
        <div className="mt-5">
          <p className="text-xs font-bold uppercase tracking-wide text-caption">Still locked</p>
          <ul className="mt-2 grid gap-2">
            {locked.map((trophy) => {
              const progress = Math.min(trophy.threshold, Math.max(0, trophy.progress));
              return (
                <li
                  key={trophy.id}
                  className="flex items-center gap-3 rounded-2xl border border-line bg-raised px-3 py-3 opacity-70"
                >
                  <TrophyBadgeImg
                    path={trophy.badgeImage}
                    alt=""
                    className="h-10 w-10 object-contain grayscale"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-primary">{trophy.title}</span>
                    <span className="block text-sm text-muted">{trophy.criteria}</span>
                    <span className="mt-1 block text-xs font-semibold text-muted">
                      {progress.toLocaleString()} / {trophy.threshold.toLocaleString()}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-2">
        <Button type="button" disabled={saving} onClick={() => onSave(draft)}>
          {saving ? 'Saving…' : 'Save shelf'}
        </Button>
        <Button type="button" variant="ghost" disabled={saving} onClick={onClose}>
          Cancel
        </Button>
      </div>
    </Modal>
  );
}
