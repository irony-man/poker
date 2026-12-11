'use client';

const TAB_WIDTHS = ['w-16', 'w-14', 'w-14', 'w-14', 'w-14', 'w-20', 'w-24', 'w-16', 'w-16'];

export function ProfileSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex w-full flex-col gap-5 sm:gap-6"
    >
      <span className="sr-only">Loading profile…</span>

      <div aria-hidden="true" className="flex w-full flex-col gap-5 sm:gap-6">
        {/* Header banner (mirrors AccountHeader) */}
        <section className="rounded-[28px] bg-chrome [--on-chrome:255_255_255]">
          <div className="flex animate-pulse flex-wrap items-center gap-x-6 gap-y-4 p-5 sm:p-7">
            <div className="flex min-w-[18rem] flex-1 items-center gap-4">
              <div className="h-[88px] w-[88px] shrink-0 rounded-full bg-on-chrome/15 ring-[3px] ring-brass/40" />
              <div className="min-w-[8rem] flex-1 space-y-2.5">
                <div className="flex items-center gap-3">
                  <div className="h-8 w-40 rounded-lg bg-on-chrome/20" />
                  <div className="h-4 w-14 rounded-full bg-on-chrome/15" />
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  <div className="h-4 w-32 rounded bg-on-chrome/15" />
                  <div className="h-4 w-20 rounded bg-on-chrome/15" />
                </div>
                <div className="h-3.5 w-28 rounded bg-on-chrome/10" />
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-3">
              {[0, 1].map((key) => (
                <div
                  key={key}
                  className="flex items-center gap-3 rounded-2xl border border-on-chrome/15 bg-on-chrome/10 px-4 py-3"
                >
                  <div className="h-8 w-8 rounded-full bg-on-chrome/15" />
                  <div className="space-y-1.5">
                    <div className="h-3 w-12 rounded bg-on-chrome/15" />
                    <div className="h-6 w-20 rounded bg-on-chrome/20" />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex shrink-0">
              <div className="h-9 w-24 rounded-xl bg-on-chrome/15" />
            </div>
          </div>
        </section>

        {/* Tabs bar */}
        <div className="overflow-hidden rounded-[16px] border border-line bg-panel px-3 py-2.5 shadow-elev-sm">
          <div className="flex animate-pulse items-center gap-3">
            {TAB_WIDTHS.map((width, idx) => (
              <div key={idx} className={`h-7 shrink-0 rounded-lg bg-raised ${width}`} />
            ))}
          </div>
        </div>

        {/* Overview quick links + recovery card */}
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-4">
            <div className="h-5 w-24 animate-pulse rounded bg-raised" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[0, 1, 2, 3].map((key) => (
                <div
                  key={key}
                  className="flex animate-pulse flex-col items-start gap-2.5 rounded-2xl border border-line bg-panel p-5"
                >
                  <div className="h-10 w-10 rounded-xl bg-raised" />
                  <div className="h-5 w-24 rounded bg-raised" />
                  <div className="h-4 w-36 rounded bg-raised" />
                </div>
              ))}
            </div>
          </div>

          <section className="animate-pulse rounded-2xl border border-line bg-panel p-5 sm:p-6">
            <div className="h-5 w-40 rounded bg-raised" />
            <div className="mt-2 h-4 w-72 max-w-full rounded bg-raised" />
            <div className="mt-5 flex flex-col gap-3">
              <div className="h-12 w-full rounded-xl bg-raised" />
              <div className="h-12 w-full rounded-xl bg-raised" />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
