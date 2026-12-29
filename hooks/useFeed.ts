import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { fetchFeed, reactToFeedItem, type FeedItem, type FeedReaction } from '@/services/feed';

export type SwipeDirection = 'left' | 'right' | 'up' | 'down';
export type SwipeDecision = 'left' | 'right' | 'up';
type FeedEntry = { item: FeedItem; decision: SwipeDecision | null };
type LoadMode = 'initial' | 'refresh' | 'more';
type FeedState = {
  entries: FeedEntry[];
  nextOffset: number;
  hasMore: boolean;
  loading: LoadMode | null;
  error: string | null;
};

const PREFETCH_REMAINING = 15;

const REACTIONS: Record<SwipeDecision, FeedReaction> = {
  left: { action: 'dislike', polarity: 'negative' },
  right: { action: 'like', polarity: 'positive' },
  up: { action: 'open', polarity: 'positive' },
};

function mergeEntries(entries: FeedEntry[], items: FeedItem[], replace: boolean) {
  const result = replace ? entries.filter((entry) => entry.decision !== null) : [...entries];
  const seen = new Set(result.map((entry) => entry.item.id));
  for (const item of items) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      result.push({ item, decision: null });
    }
  }
  return result;
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function useFeed(token: string) {
  const [state, setState] = useState<FeedState>({
    entries: [], nextOffset: 0, hasMore: true, loading: 'initial', error: null,
  });
  const [isReacting, setIsReacting] = useState(false);
  const pageRequest = useRef<AbortController | null>(null);
  const reactionRequest = useRef<AbortController | null>(null);

  const loadPage = useCallback(async (mode: LoadMode, offset = 0) => {
    if (reactionRequest.current || (mode === 'more' && pageRequest.current)) return;
    pageRequest.current?.abort();
    const request = new AbortController();
    pageRequest.current = request;
    setState((previous) => ({ ...previous, loading: mode, error: null }));
    try {
      const response = await fetchFeed(token, offset, request.signal);
      if (pageRequest.current !== request) return;
      setState((previous) => ({
        entries: mergeEntries(previous.entries, response.items, mode !== 'more'),
        nextOffset: offset + response.items.length,
        hasMore: response.has_more && response.items.length > 0,
        loading: null,
        error: null,
      }));
    } catch (error) {
      if (pageRequest.current !== request) return;
      setState((previous) => ({ ...previous, loading: null, error: errorMessage(error, '推荐加载失败') }));
    } finally {
      if (pageRequest.current === request) pageRequest.current = null;
    }
  }, [token]);

  useEffect(() => {
    void loadPage('initial');
    return () => {
      pageRequest.current?.abort();
      pageRequest.current = null;
      reactionRequest.current?.abort();
      reactionRequest.current = null;
    };
  }, [loadPage]);

  const items = useMemo(() => state.entries.filter((entry) => entry.decision === null).map((entry) => entry.item), [state.entries]);

  const loadMore = useCallback(() => {
    if (state.hasMore && !state.loading && !state.error && !isReacting) {
      void loadPage('more', state.nextOffset);
    }
  }, [state.hasMore, state.loading, state.error, state.nextOffset, isReacting, loadPage]);

  useEffect(() => {
    if (items.length <= PREFETCH_REMAINING && state.hasMore && !state.loading && !state.error && !isReacting) {
      void loadPage('more', state.nextOffset);
    }
  }, [items.length, state.hasMore, state.loading, state.error, state.nextOffset, isReacting, loadPage]);

  const refresh = useCallback(() => {
    void loadPage('refresh');
  }, [loadPage]);

  const swipe = useCallback(async (item: FeedItem, direction: SwipeDecision) => {
    if (reactionRequest.current || !items.some((entry) => entry.id === item.id)) return;
    // 反馈会改变后端候选集合，取消旧分页，成功后从头续扫并按 ID 去重。
    pageRequest.current?.abort();
    pageRequest.current = null;
    const request = new AbortController();
    reactionRequest.current = request;
    setIsReacting(true);
    setState((previous) => ({
      ...previous,
      entries: previous.entries.map((entry) => entry.item.id === item.id ? { ...entry, decision: direction } : entry),
      loading: null,
      error: null,
    }));
    try {
      await reactToFeedItem(token, item.id, REACTIONS[direction], request.signal);
      if (reactionRequest.current !== request) return;
      setState((previous) => ({ ...previous, nextOffset: 0, hasMore: true }));
    } catch (error) {
      if (reactionRequest.current !== request) return;
      setState((previous) => ({
        ...previous,
        entries: previous.entries.map((entry) => entry.item.id === item.id ? { ...entry, decision: null } : entry),
        error: errorMessage(error, '反馈提交失败，请重试'),
      }));
    } finally {
      if (reactionRequest.current === request) {
        reactionRequest.current = null;
        setIsReacting(false);
      }
    }
  }, [items, token]);

  return {
    items,
    loading: state.loading,
    error: state.error,
    hasMore: state.hasMore,
    isReacting,
    refresh,
    swipe,
    loadMore,
  };
}
