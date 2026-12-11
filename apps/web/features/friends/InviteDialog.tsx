'use client';
import { Button } from '@/components/ui';

import { useId, type ReactNode, type RefObject } from 'react';
import { Modal } from '@/components/ui/Modal';
import { XIcon } from './icons';

/** Centered invite popup: close X, icon, title, one-line description, body. */
export function InviteDialog({
  open,
  onClose,
  icon,
  title,
  description,
  initialFocusRef,
  children,
}: {
  open: boolean;
  onClose: () => void;
  icon: ReactNode;
  title: string;
  description: string;
  /** Element to focus on open; defaults to the first focusable (the close button). */
  initialFocusRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const titleId = useId();
  const descId = useId();

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      describedBy={descId}
      size="sm"
      initialFocusRef={initialFocusRef}
      overlayClassName="lobby-paper bg-overlay/55 backdrop-blur-[3px]"
      panelClassName="surface-modal"
      contentClassName="relative px-5 pb-5 pt-6"
    >
      <Button variant="unstyled"
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute right-3 top-3 rounded-lg p-1.5 text-muted transition hover:bg-sidebar/10 hover:text-primary"
      >
        <XIcon className="h-5 w-5" />
      </Button>
      <div className="flex flex-col items-center text-center">
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-sidebar/10 text-sidebar">
          {icon}
        </div>
        <h2 id={titleId} className="font-display text-xl font-bold text-sidebar">
          {title}
        </h2>
        <p id={descId} className="mt-1.5 text-sm leading-relaxed text-muted">
          {description}
        </p>
      </div>
      <div className="mt-5">{children}</div>
    </Modal>
  );
}
