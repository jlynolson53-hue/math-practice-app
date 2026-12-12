import { useEffect, useState } from 'react';

/** 平板竖屏及以上：单栏放大布局 */
export const TABLET_QUERY = '(min-width: 600px)';
/** 平板横屏 / 大屏：双栏布局 */
export const WIDE_QUERY = '(min-width: 900px)';

export function useMediaQuery(query: string): boolean {
  const getMatch = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : false;

  const [matches, setMatches] = useState<boolean>(getMatch);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(query);
    const handler = () => setMatches(mql.matches);
    handler();
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, [query]);

  return matches;
}
