import { cn } from '@/lib/cn';
import { Skeleton } from './Skeleton';

export type PageSkeletonVariant =
  | 'default'
  | 'hero'
  | 'list'
  | 'rows'
  | 'form'
  | 'cards'
  | 'profile'
  | 'home'
  | 'messages'
  | 'compact';

const LABELS: Record<PageSkeletonVariant, string> = {
  default: 'Loading…',
  hero: 'Loading…',
  list: 'Loading…',
  rows: 'Loading…',
  form: 'Loading…',
  cards: 'Loading games…',
  profile: 'Loading profile…',
  home: 'Loading Home',
  messages: 'Loading messages…',
  compact: 'Loading…',
};

/**
 * Page-level loading placeholder. Use instead of LoadingScreen on lobby routes
 * so the chrome stays put and the main pane mirrors the real layout.
 */
export function PageSkeleton({
  variant = 'default',
  label,
  className,
}: {
  variant?: PageSkeletonVariant;
  label?: string;
  className?: string;
}) {
  const status = label ?? LABELS[variant];

  if (variant === 'compact') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className={cn(
          'flex min-h-[12rem] w-full flex-col items-center justify-center gap-3 py-12 sm:min-h-[14rem] sm:py-16',
          className,
        )}
      >
        <span className="sr-only">{status}</span>
        <CompactBones />
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn('w-full', className)}
    >
      <span className="sr-only">{status}</span>
      {variant === 'home' ? <HomeBones /> : null}
      {variant === 'profile' ? <ProfileBones /> : null}
      {variant === 'hero' ? <HeroBones /> : null}
      {variant === 'list' ? <ListBones /> : null}
      {variant === 'rows' ? <RowBones /> : null}
      {variant === 'form' ? <FormBones /> : null}
      {variant === 'cards' ? <CardsBones /> : null}
      {variant === 'messages' ? <MessagesBones /> : null}
      {variant === 'default' ? <DefaultBones /> : null}
    </div>
  );
}

function TitleBlock({ wide = false }: { wide?: boolean }) {
  return (
    <div className="mb-5 space-y-2.5" aria-hidden>
      <Skeleton className="h-3 w-20" rounded="full" />
      <Skeleton className={cn('h-9', wide ? 'w-64 max-w-full' : 'w-48 max-w-full')} rounded="xl" />
      <Skeleton className="h-4 w-full max-w-md" />
    </div>
  );
}

function DefaultBones() {
  return (
    <div className="flex flex-col gap-5" aria-hidden>
      <TitleBlock wide />
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1, 2, 3].map((key) => (
          <CardBone key={key} />
        ))}
      </div>
    </div>
  );
}

function HeroBones() {
  return (
    <div className="flex flex-col gap-5" aria-hidden>
      <div className="lobby-art-bleed min-h-[280px] animate-pulse rounded-none bg-chrome sm:min-h-[320px] sm:rounded-[28px]" />
      <div className="flex flex-wrap items-center gap-2">
        {[0, 1, 2, 3].map((key) => (
          <Skeleton key={key} className="h-9 w-24" rounded="full" />
        ))}
        <Skeleton className="h-9 min-w-[8rem] flex-1 sm:max-w-[13rem]" rounded="xl" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1].map((key) => (
          <Skeleton key={key} className="h-48 w-full" rounded="2xl" />
        ))}
      </div>
    </div>
  );
}

function ListBones() {
  return (
    <div className="flex flex-col gap-5" aria-hidden>
      <TitleBlock />
      <RowBones />
    </div>
  );
}

function RowBones({ count = 5 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      {Array.from({ length: count }, (_, key) => (
        <div
          key={key}
          className="flex items-center gap-3 rounded-2xl border border-line bg-panel p-4"
        >
          <Skeleton className="h-11 w-11 shrink-0" rounded="full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
          <Skeleton className="h-8 w-16 shrink-0" rounded="xl" />
        </div>
      ))}
    </div>
  );
}

function FormBones() {
  return (
    <div className="flex flex-col gap-5" aria-hidden>
      <TitleBlock wide />
      <div className="rounded-[20px] border border-line bg-panel p-5 shadow-elev-sm sm:p-6">
        <div className="space-y-4">
          {[0, 1, 2].map((key) => (
            <div key={key} className="space-y-2">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-11 w-full" rounded="xl" />
            </div>
          ))}
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-11 w-full" rounded="xl" />
            <Skeleton className="h-11 w-full" rounded="xl" />
          </div>
          <Skeleton className="mt-2 h-12 w-full sm:w-40" rounded="xl" />
        </div>
      </div>
    </div>
  );
}

function CardsBones() {
  return (
    <div className="flex flex-col gap-5" aria-hidden>
      <TitleBlock />
      <div className="flex flex-wrap gap-2">
        {[0, 1, 2, 3].map((key) => (
          <Skeleton key={key} className="h-9 w-24" rounded="full" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <CardBone key={key} tall />
        ))}
      </div>
    </div>
  );
}

function MessagesBones() {
  return (
    <div className="flex h-full min-h-[20rem] flex-col gap-4" aria-hidden>
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-8 w-40" rounded="xl" />
        <Skeleton className="h-10 w-28" rounded="xl" />
      </div>
      <Skeleton className="h-11 w-full" rounded="xl" />
      <div className="flex flex-col gap-2">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <div
            key={key}
            className="flex items-center gap-3 rounded-[18px] border border-line bg-[rgb(var(--lobby-card))] px-4 py-3"
          >
            <Skeleton className="h-12 w-12 shrink-0" rounded="full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-2/3" />
            </div>
            <Skeleton className="h-3 w-10 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

function CompactBones() {
  return (
    <div className="flex flex-col items-center gap-3" aria-hidden>
      <Skeleton className="h-16 w-16 sm:h-20 sm:w-20" rounded="full" />
      <Skeleton className="h-4 w-28" rounded="full" />
      <Skeleton className="h-3 w-40" rounded="full" />
    </div>
  );
}

function HomeBones() {
  return (
    <div className="home-page flex flex-col gap-6 md:gap-8" aria-hidden>
      <div className="home-welcome home-skel-hero">
        <div className="home-welcome-copy flex flex-col gap-4">
          <div className="flex items-start gap-4">
            <Skeleton className="h-[72px] w-[72px] shrink-0" rounded="full" />
            <div className="min-w-0 flex-1 space-y-3">
              <Skeleton className="block h-4 w-28" rounded="full" />
              <Skeleton className="block h-9 w-40" rounded="full" />
              <Skeleton className="block h-4 w-full max-w-sm" rounded="full" />
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Skeleton className="h-11 w-full sm:w-36" rounded="full" />
            <Skeleton className="h-11 w-full sm:w-36" rounded="full" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-8 w-28" rounded="full" />
            <Skeleton className="h-8 w-32" rounded="full" />
            <Skeleton className="h-8 w-36" rounded="full" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="way-play-card overflow-hidden">
            <Skeleton className="h-36 w-full" rounded="none" />
            <div className="flex items-center gap-3 p-4">
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="block h-4 w-2/3" rounded="full" />
                <Skeleton className="block h-3 w-full" rounded="full" />
              </div>
              <Skeleton className="h-9 w-9 shrink-0" rounded="full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ProfileBones() {
  const tabWidths = ['w-16', 'w-14', 'w-14', 'w-14', 'w-14', 'w-20', 'w-24', 'w-16', 'w-16'];
  return (
    <div className="flex w-full flex-col gap-5 sm:gap-6" aria-hidden>
      <section className="rounded-[28px] bg-chrome [--on-chrome:255_255_255]">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4 p-5 sm:p-7">
          <div className="flex min-w-[18rem] flex-1 items-center gap-4">
            <span className="h-[88px] w-[88px] shrink-0 animate-pulse rounded-full bg-on-chrome/15 ring-[3px] ring-brass/40" />
            <div className="min-w-[8rem] flex-1 space-y-2.5">
              <div className="flex items-center gap-3">
                <span className="h-8 w-40 animate-pulse rounded-lg bg-on-chrome/20" />
                <span className="h-4 w-14 animate-pulse rounded-full bg-on-chrome/15" />
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <span className="h-4 w-32 animate-pulse rounded bg-on-chrome/15" />
                <span className="h-4 w-20 animate-pulse rounded bg-on-chrome/15" />
              </div>
              <span className="block h-3.5 w-28 animate-pulse rounded bg-on-chrome/10" />
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            {[0, 1].map((key) => (
              <div
                key={key}
                className="flex items-center gap-3 rounded-2xl border border-on-chrome/15 bg-on-chrome/10 px-4 py-3"
              >
                <span className="h-8 w-8 animate-pulse rounded-full bg-on-chrome/15" />
                <div className="space-y-1.5">
                  <span className="block h-3 w-12 animate-pulse rounded bg-on-chrome/15" />
                  <span className="block h-6 w-20 animate-pulse rounded bg-on-chrome/20" />
                </div>
              </div>
            ))}
          </div>
          <div className="flex shrink-0">
            <span className="h-9 w-24 animate-pulse rounded-xl bg-on-chrome/15" />
          </div>
        </div>
      </section>

      <div className="overflow-hidden rounded-[16px] border border-line bg-panel px-3 py-2.5 shadow-elev-sm">
        <div className="flex items-center gap-3">
          {tabWidths.map((width, idx) => (
            <Skeleton key={idx} className={cn('h-7 shrink-0', width)} />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-5 w-24" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((key) => (
              <div
                key={key}
                className="flex flex-col items-start gap-2.5 rounded-2xl border border-line bg-panel p-5"
              >
                <Skeleton className="h-10 w-10" rounded="xl" />
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-4 w-36" />
              </div>
            ))}
          </div>
        </div>
        <section className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="mt-2 h-4 w-72 max-w-full" />
          <div className="mt-5 flex flex-col gap-3">
            <Skeleton className="h-12 w-full" rounded="xl" />
            <Skeleton className="h-12 w-full" rounded="xl" />
          </div>
        </section>
      </div>
    </div>
  );
}

function CardBone({ tall = false }: { tall?: boolean }) {
  return (
    <div className="flex flex-col gap-3 overflow-hidden rounded-[20px] border border-line bg-panel p-4 shadow-elev-sm">
      <Skeleton className={cn('w-full', tall ? 'h-28' : 'h-24')} rounded="xl" />
      <Skeleton className="h-5 w-2/5" />
      <Skeleton className="h-8 w-full" rounded="full" />
    </div>
  );
}
