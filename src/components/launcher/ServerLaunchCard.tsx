import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "@iconify/react";
import { cn } from "../../lib/utils";
import { useServerPingStore } from "../../store/server-ping-store";
import { useStreamerMode } from "../../store/streamer-mode-store";
import { Redacted } from "../ui/Redacted";
import { parseMotdToHtml } from "../../utils/motd-utils";
import { useProfileLaunch } from "../../hooks/useProfileLaunch";
import { LaunchState } from "../../store/launch-state-store";
import type { ServerPingInfo } from "../../types/minecraft";
import { DeckLaunchButton, LaunchDeckShell } from "./LaunchDeckShell";

interface ServerLaunchCardProps {
  serverAddress: string;
  serverName: string;
  profileId: string;
  onMods: () => void;
}

export function ServerLaunchCard({
  serverAddress,
  serverName,
  profileId,
  onMods,
}: ServerLaunchCardProps) {
  const { t } = useTranslation();
  const streamerMode = useStreamerMode();
  const [serverInfo, setServerInfo] = useState<ServerPingInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const getPing = useServerPingStore((state) => state.getPing);
  const subscribe = useServerPingStore((state) => state.subscribe);
  const triggerBackgroundPing = useServerPingStore((state) => state.triggerBackgroundPing);

  const {
    isLaunching,
    statusMessage,
    launchState,
    handleQuickPlayLaunch
  } = useProfileLaunch({
    profileId,
    quickPlayMultiplayer: serverAddress,
    onLaunchSuccess: () => {
      console.log(`[ServerLaunchCard] Launch successful for ${serverAddress}`);
    },
    onLaunchError: (error) => {
      console.error(`[ServerLaunchCard] Launch error:`, error);
    },
  });

  useEffect(() => {
    const cached = getPing(serverAddress);
    if (cached) {
      setServerInfo(cached);
      setIsLoading(false);
    }

    const unsubscribe = subscribe(serverAddress, (info) => {
      setServerInfo(info);
      setIsLoading(false);
    });

    const interval = setInterval(() => {
      triggerBackgroundPing(serverAddress);
    }, 30000);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, [serverAddress, getPing, subscribe, triggerBackgroundPing]);

  const motdHtml = serverInfo?.description_json
    ? parseMotdToHtml(serverInfo.description_json)
    : serverInfo?.description
      ? parseMotdToHtml(serverInfo.description)
      : null;

  const failed = !isLaunching && launchState === LaunchState.ERROR && Boolean(statusMessage);

  return (
    <LaunchDeckShell
      launching={isLaunching}
      media={
        <div className="flex h-full w-full items-center justify-center overflow-hidden bg-white/5">
          {serverInfo?.favicon_base64 ? (
            <img
              src={`data:image/png;base64,${serverInfo.favicon_base64}`}
              alt={serverName}
              className="h-full w-full object-cover"
              style={{ imageRendering: "pixelated" }}
            />
          ) : (
            <Icon
              icon={isLoading ? "svg-spinners:ring-resize" : "solar:server-square-bold"}
              className="h-8 w-8 text-white/60"
            />
          )}
        </div>
      }
      actions={
        <>
          <button
            type="button"
            onClick={onMods}
            disabled={isLaunching}
            className="flex w-16 flex-col items-center justify-center gap-1 bg-white/[0.06] font-smallcaps text-xs text-white/70 transition-colors hover:bg-white/[0.12] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Icon icon="solar:box-bold" className="h-5 w-5" />
            {t("server.mods")}
          </button>
          <DeckLaunchButton
            label={t("server.join")}
            stopLabel={t("server.stop")}
            launching={isLaunching}
            onClick={() => void handleQuickPlayLaunch(undefined, serverAddress)}
          />
        </>
      }
    >
      {statusMessage ? (
        <span
          className={cn("line-clamp-2 font-minecraft text-sm", failed ? "text-red-400" : "text-white/85")}
          title={statusMessage}
        >
          {statusMessage}
        </span>
      ) : (
        <div
          className="motd-container line-clamp-2 whitespace-pre-wrap break-words font-minecraft text-xs leading-tight"
          title={serverInfo?.description || (streamerMode ? undefined : serverAddress)}
        >
          {isLoading && !serverInfo ? (
            <span className="text-white/50">{t("server.pinging")}</span>
          ) : motdHtml ? (
            <span dangerouslySetInnerHTML={{ __html: motdHtml }} />
          ) : (
            <span className="text-white/50">{streamerMode ? <Redacted /> : serverAddress}</span>
          )}
        </div>
      )}
      {serverInfo && !statusMessage && (
        <div className="mt-1.5 flex items-center gap-2 font-minecraft text-xs text-white/60">
          <img
            src={`/minecraft/ping_${pingBars(serverInfo.latency_ms)}.png`}
            alt=""
            className="h-3.5"
            style={{ imageRendering: "pixelated" }}
          />
          <span className="truncate">
            {serverInfo.players_online ?? "?"}/{serverInfo.players_max ?? "?"} {t("server.players")}
          </span>
        </div>
      )}
    </LaunchDeckShell>
  );
}

function pingBars(latencyMs: number | null): string {
  if (latencyMs === null) return "unknown";
  if (latencyMs < 80) return "5";
  if (latencyMs < 100) return "4";
  if (latencyMs < 150) return "3";
  return latencyMs < 300 ? "2" : "1";
}
