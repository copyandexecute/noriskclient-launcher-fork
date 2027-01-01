import { useCallback, useEffect, useRef, useState } from "react";
import { ModrinthService } from "../../../services/modrinth-service";
import type { ModrinthServer, ModrinthServerPage, ModrinthServerSort } from "../../../types/modrinth-servers";
import { logError } from "../../../utils/logging-utils";

const withoutDuplicates = (servers: ModrinthServer[]) => [
  ...new Map(servers.map((server) => [server.project_id, server])).values(),
];

export function useServerSearch(query: string, sort: ModrinthServerSort) {
  const [servers, setServers] = useState<ModrinthServer[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const latestRequest = useRef(0);

  const load = useCallback(
    async (offset: number) => {
      const request = ++latestRequest.current;
      const whenCurrent = (apply: () => void) => {
        if (request === latestRequest.current) apply();
      };
      setLoading(true);
      setFailed(false);
      const showPage = (page: ModrinthServerPage) => {
        setServers((shown) => (offset === 0 ? page.servers : withoutDuplicates([...shown, ...page.servers])));
        setNextOffset(page.next_offset);
      };
      try {
        const page = await ModrinthService.searchServers(query, sort, offset);
        whenCurrent(() => showPage(page));
      } catch (error) {
        logError(`[ServerBrowser] search failed: ${error}`);
        whenCurrent(() => setFailed(true));
      } finally {
        whenCurrent(() => setLoading(false));
      }
    },
    [query, sort],
  );

  useEffect(() => {
    setServers([]);
    setNextOffset(null);
    void load(0);
    return () => {
      latestRequest.current++;
    };
  }, [load]);

  const loadMore = useCallback(() => {
    if (nextOffset !== null && !loading) void load(nextOffset);
  }, [load, loading, nextOffset]);

  return { servers, loading, failed, loadMore, retry: () => load(0) };
}
