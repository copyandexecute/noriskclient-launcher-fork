import { useCallback, useEffect, useState } from "react";
import { loadHideouts } from "../connection";
import type { HideoutListing } from "../protocol";

const REFRESH_MS = 15000;
const PATIENCE_MS = 10000;

interface HideoutList {
  status: "loading" | "ready" | "unreachable";
  hideouts: HideoutListing[];
}

export function useHideoutList(active: boolean): HideoutList & { retry(): void } {
  const [list, setList] = useState<HideoutList>({ status: "loading", hideouts: [] });

  const refresh = useCallback(async () => {
    try {
      setList({ status: "ready", hideouts: await loadHideouts(AbortSignal.timeout(PATIENCE_MS)) });
    } catch {
      setList((known) => (known.status === "ready" ? known : { status: "unreachable", hideouts: [] }));
    }
  }, []);

  const retry = useCallback(() => {
    setList({ status: "loading", hideouts: [] });
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!active) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [active, refresh]);

  return { ...list, retry };
}
