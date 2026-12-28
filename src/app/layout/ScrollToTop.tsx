import { useEffect } from 'react';
import { useLocation } from 'react-router';

/** Reset scroll position on route change, except when only the hash changes. */
export function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) return;
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  return null;
}
