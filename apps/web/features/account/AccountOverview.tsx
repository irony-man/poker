'use client';

import { useEffect, useMemo, useState } from 'react';
import { trophiesForFeaturedShelf, type WalletCurrency } from '@poker/protocol';
import { Button } from '@/components/ui/Button';
import { OverviewTables } from '@/features/profile/OverviewTables';
import { OverviewWalletCharts } from '@/features/profile/OverviewWalletCharts';
import { RatingPanel } from '@/features/profile/RatingPanel';
import { TrophyPickerModal } from '@/features/profile/TrophyPickerModal';
import { TrophyShelf } from '@/features/profile/TrophyShelf';
import { fetchTrophies, updateMe, type TrophyRow } from '@/lib/api';

export function AccountOverview({
  sessionToken,
  chipBalance = 0,
  whuffieBalance = 0,
  featuredTrophyIds,
  onFeaturedTrophies,
  onOpen,
}: {
  sessionToken: string;
  chipBalance?: number;
  whuffieBalance?: number;
  handsPlayed?: number;
  look?: unknown;
  tableColorId?: number;
  shortcuts?: unknown;
  avatarId?: number;
  featuredTrophyIds?: string[] | null;
  onAvatar?: (avatarId: number) => void;
  onFeaturedTrophies?: (ids: string[] | null) => void;
  onOpen?: (tab: 'wallet' | 'hands' | 'theme' | 'shortcuts' | 'tables', currency?: WalletCurrency) => void;
}) {
  const [trophies, setTrophies] = useState<TrophyRow[]>([]);
  const [trophiesLoading, setTrophiesLoading] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [featuredIds, setFeaturedIds] = useState<string[] | null>(featuredTrophyIds ?? null);

  useEffect(() => {
    setFeaturedIds(featuredTrophyIds ?? null);
  }, [featuredTrophyIds]);

  useEffect(() => {
    let cancelled = false;
    setTrophiesLoading(true);
    void fetchTrophies(sessionToken)
      .then((res) => {
        if (!cancelled) setTrophies(res.trophies ?? []);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setTrophiesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  const shelf = useMemo(
    () => trophiesForFeaturedShelf(trophies, featuredIds),
    [featuredIds, trophies],
  );

  const pickerSelection = useMemo(() => {
    if (featuredIds) return featuredIds.filter((id) => trophies.some((trophy) => trophy.id === id && trophy.earned));
    return shelf.map((trophy) => trophy.id);
  }, [featuredIds, shelf, trophies]);

  async function saveFeatured(ids: string[]) {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const next = await updateMe(sessionToken, { featuredTrophyIds: ids }, { silent: true });
      setFeaturedIds(next.featuredTrophyIds ?? ids);
      onFeaturedTrophies?.(next.featuredTrophyIds ?? ids);
      setPickerOpen(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save trophies');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <OverviewTables sessionToken={sessionToken} onSeeAll={() => onOpen?.('tables')} />
        <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-primary">Trophy shelf</h2>
            <Button type="button" variant="ghost" size="sm" onClick={() => setPickerOpen(true)}>
              Choose top 5
            </Button>
          </div>
          {saveError ? <p className="mt-2 text-sm text-danger">{saveError}</p> : null}
          {trophiesLoading ? (
            <p className="mt-4 text-sm text-muted">Loading trophies…</p>
          ) : (
            <TrophyShelf
              trophies={shelf}
              emptyLabel="No trophies are on the shelf yet. Earn one, then choose up to five to show."
            />
          )}
        </section>
      </div>
      <RatingPanel sessionToken={sessionToken} />
      <OverviewWalletCharts
        sessionToken={sessionToken}
        chipBalance={chipBalance}
        whuffieBalance={whuffieBalance}
        onOpenWallet={(currency) => onOpen?.('wallet', currency)}
      />
      <TrophyPickerModal
        open={pickerOpen}
        trophies={trophies}
        selectedIds={pickerSelection}
        saving={saving}
        onClose={() => setPickerOpen(false)}
        onSave={(ids) => void saveFeatured(ids)}
      />
    </div>
  );
}
