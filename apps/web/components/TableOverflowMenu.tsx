'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { AnchoredMenu } from '@/components/ui/AnchoredMenu';
import { Button } from '@/components/ui/Button';

export type OverflowItem = {
  id: string;
  label: string;
  onClick: () => void;
  tone?: 'default' | 'danger' | 'accent' | 'gold';
  disabled?: boolean;
};

function itemClass(tone: OverflowItem['tone']): string {
  const base =
    'flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-sidebar disabled:pointer-events-none disabled:opacity-40';
  if (tone === 'danger') {
    return `${base} font-semibold text-danger hover:bg-danger/10 focus-visible:bg-danger/10`;
  }
  if (tone === 'accent' || tone === 'gold') {
    return `${base} text-sidebar hover:bg-sidebar/8 focus-visible:bg-sidebar/8`;
  }
  return `${base} text-primary hover:bg-sidebar/8 focus-visible:bg-sidebar/8`;
}

/** Compact ⋯ menu for table / play chrome. */
export function TableOverflowMenu({
  items,
  footer,
}: {
  items: OverflowItem[];
  footer?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);

  if (items.length === 0 && !footer) return null;

  // Split non-destructive vs destructive so danger actions sit in a separate band.
  const primary = items.filter((i) => i.tone !== 'danger');
  const destructive = items.filter((i) => i.tone === 'danger');

  return (
    <div className="relative">
      <Button
        ref={triggerRef}
        type="button"
        variant="chrome"
        size="icon"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="text-base leading-none"
        title="More"
        aria-label="More table actions"
      >
        ⋯
      </Button>
      <AnchoredMenu
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={triggerRef}
        align="end"
        id={panelId}
        className="min-w-[13rem] overflow-hidden rounded-xl border border-line bg-panel py-1 text-primary shadow-[0_14px_40px_rgba(0,0,0,0.28)]"
      >
        {primary.map((item) => (
          <Button variant="unstyled"
            key={item.id}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onClick={() => {
              item.onClick();
              setOpen(false);
            }}
            className={itemClass(item.tone)}
          >
            {item.label}
          </Button>
        ))}
        {destructive.length > 0 && primary.length > 0 ? (
          <div className="my-1 border-t border-sidebar/10" role="separator" />
        ) : null}
        {destructive.map((item) => (
          <Button variant="unstyled"
            key={item.id}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onClick={() => {
              item.onClick();
              setOpen(false);
            }}
            className={itemClass('danger')}
          >
            {item.label}
          </Button>
        ))}
        {footer ? <div className="border-t border-sidebar/10 px-3 py-2">{footer}</div> : null}
      </AnchoredMenu>
    </div>
  );
}
