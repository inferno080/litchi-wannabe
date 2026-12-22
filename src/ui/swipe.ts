import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react';

/** Phones use this strip at each side for their own back and forward swipes. */
const EDGE = 32;
const DISTANCE = 60;
const MAX_MS = 600;

interface Point {
  x: number;
  y: number;
  time: number;
}

/** Returns 1 for the next page, -1 for the previous one, and 0 when it wasn't a swipe. */
export function swipeStep(from: Point, to: Point, width: number): -1 | 0 | 1 {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (from.x < EDGE || from.x > width - EDGE) return 0;
  if (to.time - from.time > MAX_MS) return 0;
  // Clearly sideways, so scrolling at a slant doesn't change the page.
  if (Math.abs(dx) < DISTANCE || Math.abs(dx) < 2 * Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

/**
 * Calls `onSwipe` for quick sideways swipes while `enabled`. Text fields and
 * anything inside `data-swipe="off"` keep their own sideways drags.
 */
export function useSwipe(enabled: boolean, onSwipe: (step: -1 | 1) => void) {
  const latest = useRef(onSwipe);
  useEffect(() => {
    latest.current = onSwipe;
  });

  useEffect(() => {
    if (!enabled) return;
    let start: Point | null = null;
    const point = (event: TouchEvent): Point => ({
      x: event.changedTouches[0].clientX,
      y: event.changedTouches[0].clientY,
      time: event.timeStamp,
    });
    const onStart = (event: TouchEvent) => {
      const owned = (event.target as Element).closest('input, select, textarea, [data-swipe="off"]');
      const zoomed = (window.visualViewport?.scale ?? 1) > 1.01;
      start = event.touches.length === 1 && !owned && !zoomed ? point(event) : null;
    };
    const onEnd = (event: TouchEvent) => {
      const step = start ? swipeStep(start, point(event), window.innerWidth) : 0;
      start = null;
      if (step) latest.current(step);
    };
    const onCancel = () => {
      start = null;
    };
    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onCancel, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onCancel);
    };
  }, [enabled]);
}

/** Slides a page in from the side it sits on, whether it was swiped or tapped to. */
export function useSlideIn(ref: RefObject<HTMLElement | null>, index: number) {
  const previous = useRef(index);
  useLayoutEffect(() => {
    const step = Math.sign(index - previous.current);
    previous.current = index;
    if (!step || !ref.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ref.current.animate(
      [{ transform: `translateX(${step * 32}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: 200, easing: 'ease-out' },
    );
  }, [ref, index]);
}
