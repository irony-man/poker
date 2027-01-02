'use client';

import { useEffect, useState } from 'react';

export type LegalTocItem = {
  id: string;
  label: string;
};

export function LegalToc({
  items,
  contactEmail,
}: {
  items: LegalTocItem[];
  contactEmail: string;
}) {
  const [activeId, setActiveId] = useState<string>(items[0]?.id ?? '');

  useEffect(() => {
    if (items.length === 0) return;

    const elements = items
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      {
        rootMargin: '-12% 0px -70% 0px',
        threshold: 0,
      },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [items]);

  const isEmail = contactEmail.includes('@');

  return (
    <aside className="space-y-4 lg:sticky lg:top-6">
      {items.length > 0 ? (
        <nav aria-label="On this page">
          <p className="mb-2.5 px-3 text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
            On this page
          </p>
          <ul className="space-y-0.5">
            {items.map((item) => {
              const active = item.id === activeId;
              return (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    onClick={() => setActiveId(item.id)}
                    className={
                      active
                        ? 'block rounded-r-xl border-l-[3px] border-primary bg-brand-soft px-3 py-2 text-xs font-semibold text-primary transition'
                        : 'block rounded-xl border-l-[3px] border-transparent px-3 py-2 text-xs font-medium text-muted transition hover:bg-lobby-card hover:text-primary'
                    }
                  >
                    {item.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}

      <div className="surface-card p-4">
        <p className="text-xs font-bold text-primary">Questions?</p>
        {isEmail ? (
          <a
            href={`mailto:${contactEmail}`}
            className="mt-1 block break-all text-xs text-muted transition hover:text-primary hover:underline"
          >
            {contactEmail}
          </a>
        ) : (
          <p className="mt-1 break-all text-xs text-muted">{contactEmail}</p>
        )}
      </div>
    </aside>
  );
}
