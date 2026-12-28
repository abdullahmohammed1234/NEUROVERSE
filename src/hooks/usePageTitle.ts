import { useEffect } from 'react';

const BASE_TITLE = 'NEUROVERSE — The Science of Intelligence, Explored.';

/** Set the document title for the current page. */
export function usePageTitle(title?: string): void {
  useEffect(() => {
    document.title = title ? `${title} — NEUROVERSE` : BASE_TITLE;
  }, [title]);
}
