import { useCallback, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { ContentTypeTabs, SERVERS_TAB } from "../modrinth/ContentTypeTabs";
import { ServerBrowser } from "../modrinth/servers/ServerBrowser";
import { ALL_MODRINTH_PROJECT_TYPES, ModrinthSearchV2 } from "../modrinth/v2/ModrinthSearchV2";
import type { Profile } from "../../types/profile";
import { useProfileStore } from "../../store/profile-store";
import { useModSearchStore } from "../../store/useModSearchStore";
import type { ModrinthProjectType } from "../../types/modrinth";
import { ErrorMessage } from "../ui/ErrorMessage";
import { setDiscordState } from "../../utils/discordRpc";
import { traceStart, traceMark } from "../../utils/perf-trace";

interface ModrinthTabV2Props {
  profiles?: Profile[];
}

export function ModrinthTabV2({
  profiles: initialProfiles = [],
}: ModrinthTabV2Props) {
  const {
    profiles: storeProfiles,
    loading,
    error,
    fetchProfiles,
  } = useProfileStore();

  const [searchParams, setSearchParams] = useSearchParams();
  const showsServers = searchParams.get("view") === SERVERS_TAB;
  const setProjectType = useModSearchStore((state) => state.setProjectType);
  const showServers = useCallback(() => setSearchParams({ view: SERVERS_TAB }), [setSearchParams]);

  const showContent = (type: ModrinthProjectType) => {
    setProjectType(type);
    setSearchParams({});
  };

  const profiles = initialProfiles.length > 0 ? initialProfiles : storeProfiles;

  useEffect(() => { setDiscordState(showsServers ? "Browsing Servers" : "Browsing Mods"); }, [showsServers]);

  useEffect(() => { traceStart('modstab'); }, []);

  useEffect(() => {
    traceMark('modstab', `profiles: ${profiles.length} from store (loading=${loading})`);
  }, [profiles.length, loading]);

  useEffect(() => {
    if (initialProfiles.length === 0 && storeProfiles.length === 0 && !loading) {
      fetchProfiles();
    }
  }, [initialProfiles.length, storeProfiles.length, loading, fetchProfiles]);

  const handleInstallSuccess = useCallback(() => {}, []);

  const memoizedSearch = useMemo(
    () => (
      <ModrinthSearchV2
        profiles={profiles}
        onInstallSuccess={handleInstallSuccess}
        className="h-full"
        traceScope="modstab"
        filtersInRail
        onShowServers={showServers}
      />
    ),
    [profiles, handleInstallSuccess, showServers],
  );

  return (
    <div className="h-full flex flex-col overflow-hidden p-4 relative">
      {error && <ErrorMessage message={error} />}

      <div className="flex-1 overflow-hidden flex space-x-4">
        {showsServers ? (
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            <ContentTypeTabs
              types={ALL_MODRINTH_PROJECT_TYPES}
              active={SERVERS_TAB}
              onTypeChange={showContent}
              onShowServers={showServers}
            />
            <ServerBrowser />
          </div>
        ) : (
          <div className="flex-1 overflow-hidden">{memoizedSearch}</div>
        )}
      </div>
    </div>
  );
}

export default ModrinthTabV2;
