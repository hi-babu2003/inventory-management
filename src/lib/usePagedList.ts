"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Page<T, S> = { items: T[]; total: number; hasMore: boolean; summary: S | null };

/**
 * Server-paginated list. `buildUrl(offset, limit)` must return the API URL for that slice.
 * Re-fetches from the start whenever `deps` change; `reload()` refreshes what is already shown.
 */
export function usePagedList<T extends { id: number }, S>(
  buildUrl: (offset: number, limit: number) => string,
  deps: unknown[],
  pageSize = 20,
) {
  const [items, setItems] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<S | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const req = useRef(0);
  const urlRef = useRef(buildUrl);
  const countRef = useRef(0);
  useEffect(() => {
    urlRef.current = buildUrl;
    countRef.current = items.length;
  });

  const fetchPage = useCallback(async (offset: number, limit: number): Promise<Page<T, S>> => {
    const res = await fetch(urlRef.current(offset, limit));
    if (!res.ok) throw new Error("load failed");
    return res.json();
  }, []);

  const loadFirst = useCallback(
    async (keep: number, showSpinner: boolean) => {
      const id = ++req.current;
      if (showSpinner) setLoading(true);
      setError(false);
      try {
        const d = await fetchPage(0, Math.max(pageSize, Math.min(keep, 200)));
        if (id !== req.current) return;
        setItems(d.items);
        setTotal(d.total);
        setHasMore(d.hasMore);
        if (d.summary) setSummary(d.summary);
      } catch {
        if (id === req.current) setError(true);
      } finally {
        if (id === req.current) setLoading(false);
      }
    },
    [fetchPage, pageSize],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadFirst(pageSize, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    const id = req.current;
    setLoadingMore(true);
    try {
      const d = await fetchPage(countRef.current, pageSize);
      if (id !== req.current) return;
      setItems((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...d.items.filter((i) => !seen.has(i.id))];
      });
      setHasMore(d.hasMore);
      setTotal(d.total);
    } catch {
      setError(true);
    } finally {
      setLoadingMore(false);
    }
  }, [fetchPage, hasMore, loadingMore, pageSize]);

  const reload = useCallback(() => loadFirst(countRef.current, false), [loadFirst]);

  return { items, setItems, total, summary, hasMore, loading, loadingMore, error, loadMore, reload };
}
