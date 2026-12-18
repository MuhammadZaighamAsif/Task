export type StickyCtaInput = {
  /** The hero section is at least partly on screen. */
  heroVisible: boolean;
  /** Any of the closing sections (final call to action, footer) is on screen. */
  endVisible: boolean;
};

/**
 * The mobile call-to-action bar shows only between the hero and the closing
 * call to action, so it never duplicates a button that is already on screen.
 */
export function shouldShowStickyCta({ heroVisible, endVisible }: StickyCtaInput): boolean {
  return !heroVisible && !endVisible;
}

/** Applies one IntersectionObserver entry to a per-target visibility map. */
export function nextVisibility(
  current: Readonly<Record<string, boolean>>,
  id: string,
  isIntersecting: boolean,
): Readonly<Record<string, boolean>> {
  if (current[id] === isIntersecting) return current;
  return { ...current, [id]: isIntersecting };
}
