'use client';

import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

const CLOSE_DISTANCE_PX = 96;
const FLICK_VELOCITY = 0.55; // px per ms
const FLICK_MIN_DISTANCE_PX = 24;

function isInteractive(target: HTMLElement): boolean {
  return Boolean(
    target.closest('button, a, input, textarea, select, [role="slider"], [contenteditable], [data-swipe-ignore]'),
  );
}

/** True when an ancestor between target and the panel is scrolled away from the top. */
function scrolledFromTop(target: HTMLElement, panel: HTMLElement): boolean {
  let el: HTMLElement | null = target;
  while (el && el !== panel) {
    if (el.scrollHeight > el.clientHeight + 1 && el.scrollTop > 0) return true;
    el = el.parentElement;
  }
  return panel.scrollTop > 0;
}

/**
 * Swipe-down-to-close for mobile bottom sheets.
 *
 * Dragging the handle always works. Dragging the panel itself only starts when
 * its content is scrolled to the top and the gesture does not begin on an
 * interactive element, so inner scrolling, inputs and sliders keep working.
 * Past ~96px (or a fast flick) it closes; otherwise the sheet springs back.
 */
export function useSheetSwipe({
  enabled,
  onClose,
  maxSheetWidth = 640,
}: {
  enabled: boolean;
  onClose: () => void;
  /** Swipe only at or below this viewport width (the caller's sheet breakpoint). */
  maxSheetWidth?: number;
}) {
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const gesture = useRef<{
    startY: number;
    /** Recent (y, t) samples — release velocity is measured over the last ~120ms. */
    samples: { y: number; t: number }[];
  } | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  function start(clientY: number): boolean {
    if (!enabled || typeof window === 'undefined' || window.innerWidth >= maxSheetWidth) return false;
    gesture.current = { startY: clientY, samples: [{ y: clientY, t: performance.now() }] };
    setDragging(true);
    return true;
  }

  function move(clientY: number) {
    const g = gesture.current;
    if (!g) return;
    const now = performance.now();
    g.samples.push({ y: clientY, t: now });
    while (g.samples.length > 2 && now - g.samples[0]!.t > 120) g.samples.shift();
    setDragY(Math.max(0, clientY - g.startY));
  }

  function end(clientY: number) {
    const g = gesture.current;
    gesture.current = null;
    setDragging(false);
    setDragY(0);
    if (!g) return;
    const distance = Math.max(0, clientY - g.startY);
    const now = performance.now();
    const windowSamples = g.samples.filter((s) => now - s.t <= 120);
    const first = windowSamples[0];
    const velocity =
      first && now > first.t ? Math.max(0, (clientY - first.y) / (now - first.t)) : 0;
    if (distance > CLOSE_DISTANCE_PX || (distance > FLICK_MIN_DISTANCE_PX && velocity > FLICK_VELOCITY)) {
      onCloseRef.current();
    }
  }

  function cancel() {
    gesture.current = null;
    setDragging(false);
    setDragY(0);
  }

  const handleProps = {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!start(e.clientY)) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      if (gesture.current) move(e.clientY);
    },
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => end(e.clientY),
    onPointerCancel: cancel,
  };

  const panelProps = {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const target = e.target as HTMLElement;
      if (isInteractive(target) || scrolledFromTop(target, e.currentTarget)) return;
      if (!start(e.clientY)) return;
      // Never capture a touch pointer: capturing suppresses the browser's
      // native touch scrolling of the sheet's content. For touch, the
      // browser owns the gesture — if it scrolls, it fires pointercancel
      // (resetting the drag); sheet dismissal on touch goes via the handle.
      if (e.pointerType !== 'touch') {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }
    },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      if (gesture.current) move(e.clientY);
    },
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => end(e.clientY),
    onPointerCancel: cancel,
  };

  return {
    dragY,
    dragging,
    handleProps,
    panelProps,
    sheetStyle: {
      transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
      transition: dragging ? 'none' : 'transform 200ms ease-out',
    } as const,
  };
}
