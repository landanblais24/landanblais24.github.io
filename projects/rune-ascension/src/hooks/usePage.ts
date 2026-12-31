import { useCallback, useEffect, useState } from 'react';
import { isPageId, type PageId } from '../config/navigation';

function readHash(): PageId {
  const value = window.location.hash.replace(/^#\/?/, '');
  return isPageId(value) ? value : 'home';
}

/** Current page, kept in the URL hash so refreshes and back/forward work. */
export function usePage(): [PageId, (page: PageId) => void] {
  const [page, setPage] = useState<PageId>(readHash);

  // Every page starts at the top, however it was reached (click, link, back button).
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [page]);

  useEffect(() => {
    const onHash = () => setPage(readHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((next: PageId) => {
    if (readHash() !== next) window.location.hash = `/${next}`;
    setPage(next);
  }, []);

  return [page, navigate];
}
