'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';

const MENU_GAP = 4;
const VIEWPORT_MARGIN = 8;

export type AnchoredMenuAlign = 'start' | 'end' | 'center';

type AnchoredMenuProps = {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLElement | null>;
  /** Preferred horizontal alignment to the trigger; clamps into the viewport. */
  align?: AnchoredMenuAlign;
  className?: string;
  role?: string;
  id?: string;
  children: ReactNode;
};

/**
 * Fixed, portaled menu panel that stays inside the viewport.
 * Drop in place of `absolute left-0` / `right-0` toolkits that clip on mobile.
 */
export function AnchoredMenu({
  open,
  onClose,
  anchorRef,
  align = 'end',
  className,
  role = 'menu',
  id,
  children,
}: AnchoredMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties | null>(null);

  const position = useCallback(() => {
    const anchor = anchorRef.current;
    const menu = menuRef.current;
    if (!anchor || !menu) return;

    const rect = anchor.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.max(menuRect.width, 1);
    const height = Math.max(menuRect.height, 1);

    let left =
      align === 'start'
        ? rect.left
        : align === 'center'
          ? rect.left + rect.width / 2 - width / 2
          : rect.right - width;
    const maxLeft = Math.max(VIEWPORT_MARGIN, vw - width - VIEWPORT_MARGIN);
    left = Math.min(Math.max(VIEWPORT_MARGIN, left), maxLeft);

    const below = rect.bottom + MENU_GAP;
    const spaceBelow = vh - below - VIEWPORT_MARGIN;
    const spaceAbove = rect.top - MENU_GAP - VIEWPORT_MARGIN;
    const placeAbove = spaceBelow < height && spaceAbove > spaceBelow;
    const top = placeAbove
      ? Math.max(VIEWPORT_MARGIN, rect.top - MENU_GAP - height)
      : Math.min(below, Math.max(VIEWPORT_MARGIN, vh - height - VIEWPORT_MARGIN));

    setStyle({
      position: 'fixed',
      top,
      left,
      zIndex: 80,
    });
  }, [anchorRef, align]);

  useLayoutEffect(() => {
    if (!open) {
      setStyle(null);
      return;
    }
    position();
  }, [open, position, children]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (anchorRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const onScroll = (event: Event) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      position();
    };
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', position);
    return () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', position);
    };
  }, [open, onClose, position, anchorRef]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={menuRef}
      id={id}
      role={role}
      style={style ?? { position: 'fixed', visibility: 'hidden', zIndex: 80 }}
      // lobby-paper rebinds panel/ink tokens outside .lobby-shell (body portal).
      className={cn('lobby-paper text-primary', className)}
    >
      {children}
    </div>,
    document.body,
  );
}
