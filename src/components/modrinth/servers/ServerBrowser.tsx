import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Virtuoso } from "react-virtuoso";
import { useDebounce } from "../../../hooks/useDebounce";
import { useGlobalModalStore } from "../../../hooks/useGlobalModal";
import type { ModrinthServer, ModrinthServerSort } from "../../../types/modrinth-servers";
import { Button } from "../../ui/buttons/Button";
import { EmptyState } from "../../ui/EmptyState";
import { LoadingSpinner } from "../../ui/LoadingSpinner";
import { SearchWithFilters } from "../../ui/SearchWithFilters";
import { ServerCard } from "./ServerCard";
import { ServerStartDialog } from "./ServerStartDialog";
import { useServerSearch } from "./useServerSearch";

const START_DIALOG = "server-start";
const SEARCH_DELAY_MS = 300;

export function ServerBrowser() {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ModrinthServerSort>("popular");
  const { servers, loading, failed, loadMore, retry } = useServerSearch(useDebounce(query.trim(), SEARCH_DELAY_MS), sort);

  const start = useCallback((server: ModrinthServer) => {
    const { openModal, closeModal } = useGlobalModalStore.getState();
    openModal(START_DIALOG, <ServerStartDialog server={server} onClose={() => closeModal(START_DIALOG)} />);
  }, []);

  const results = () => {
    if (servers.length > 0) {
      return (
        <Virtuoso
          data={servers}
          endReached={loadMore}
          computeItemKey={(_, server) => server.project_id}
          itemContent={(_, server) => (
            <div className="pb-2 pr-2">
              <ServerCard server={server} onStart={start} />
            </div>
          )}
        />
      );
    }
    if (loading) {
      return (
        <div className="h-full flex items-center justify-center">
          <LoadingSpinner />
        </div>
      );
    }
    if (failed) {
      return (
        <EmptyState
          icon="solar:danger-triangle-bold"
          message={t("content.search.error", { source: "Modrinth" })}
          compact
          action={<Button size="sm" onClick={retry}>{t("common.try_again")}</Button>}
        />
      );
    }
    return <p className="p-4 text-center text-sm text-gray-400">{t("content.search.no_results")}</p>;
  };

  return (
    <>
      <div className="mb-4">
        <SearchWithFilters
          placeholder={t("modrinth.servers.search")}
          searchValue={query}
          onSearchChange={setQuery}
          sortOptions={[
            { value: "popular", label: t("modrinth.servers.sort.popular"), icon: "solar:fire-bold" },
            { value: "players", label: t("modrinth.servers.sort.players"), icon: "solar:users-group-rounded-bold" },
            { value: "newest", label: t("modrinth.sort.newest"), icon: "solar:clock-circle-bold" },
            { value: "updated", label: t("modrinth.sort.recently_updated"), icon: "solar:refresh-bold" },
          ]}
          sortValue={sort}
          onSortChange={(value) => setSort(value as ModrinthServerSort)}
          showFilter={false}
        />
      </div>
      <div className="flex-1 min-h-0">{results()}</div>
    </>
  );
}
