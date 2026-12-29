import { useCallback, useEffect, useRef, useState } from 'react';

import { fetchArticleDetail } from '@/services/articles';
import { getCachedArticleDetail, setCachedArticleDetail } from '@/storage/article-storage';
import type { Article, ArticleDetail } from '@/types/article';

export function useArticleDetail(token?: string | null) {
  const [activeArticle, setActiveArticle] = useState<Article | null>(null);
  const [activeDetail, setActiveDetail] = useState<ArticleDetail | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const detailRequest = useRef<AbortController | null>(null);

  const cancelDetailRequest = useCallback(() => {
    detailRequest.current?.abort();
    detailRequest.current = null;
  }, []);

  const closeArticle = useCallback(() => {
    cancelDetailRequest();
    setActiveArticle(null);
    setActiveDetail(null);
    setIsLoading(false);
    setError(null);
  }, [cancelDetailRequest]);

  useEffect(() => {
    return cancelDetailRequest;
  }, [token, cancelDetailRequest]);

  const openArticle = useCallback(async (article: Article) => {
    cancelDetailRequest();
    setActiveArticle(article);
    setActiveDetail(null);
    setIsLoading(true);
    setError(null);
    const request = new AbortController();
    detailRequest.current = request;
    try {
      const cached = await getCachedArticleDetail(article.id);
      if (detailRequest.current !== request) return;
      if (cached) {
        setActiveDetail(cached);
        return;
      }
      const detail = await fetchArticleDetail(article.id, token, request.signal);
      if (detailRequest.current !== request) return;
      setActiveDetail(detail);
      await setCachedArticleDetail(detail);
    } catch (err) {
      if (detailRequest.current !== request) return;
      if (err instanceof Error && err.name === 'AbortError') return;
      setActiveDetail(null);
      setError('正文加载失败，请稍后重试');
    } finally {
      if (detailRequest.current === request) {
        detailRequest.current = null;
        setIsLoading(false);
      }
    }
  }, [token, cancelDetailRequest]);

  const retryDetail = useCallback(() => {
    if (activeArticle) {
      void openArticle(activeArticle);
    }
  }, [activeArticle, openArticle]);

  return {
    activeArticle,
    activeDetail,
    sheetVisible: activeArticle !== null,
    isLoading,
    error,
    openArticle,
    closeArticle,
    retryDetail,
  };
}
