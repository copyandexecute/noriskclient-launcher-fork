import { useEffect } from "react";
import { useInView } from "react-intersection-observer";

interface LoadMoreTriggerProps {
  hasMore: boolean;
  fetching: boolean;
  onLoadMore?: () => void;
  prefetchDistance: number;
  scrollArea?: Element | null;
}

export function LoadMoreTrigger({ hasMore, fetching, onLoadMore, prefetchDistance, scrollArea }: LoadMoreTriggerProps) {
  const { ref, inView } = useInView({ root: scrollArea, rootMargin: `${prefetchDistance}px 0px` });
  useEffect(() => {
    if (inView && hasMore && !fetching) onLoadMore?.();
  }, [inView, hasMore, fetching, onLoadMore]);
  if (!hasMore) return null;
  return <div ref={ref} aria-hidden className="h-px w-full" />;
}
