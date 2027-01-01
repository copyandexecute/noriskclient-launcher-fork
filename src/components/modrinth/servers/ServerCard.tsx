import { memo } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "@iconify/react";
import { useThemeStore } from "../../../store/useThemeStore";
import { recommendedVersion } from "../../../lib/server-profiles";
import { loaderLabel } from "../../../lib/loader-icons";
import type { ModrinthServer } from "../../../types/modrinth-servers";
import { ActionButton } from "../../ui/ActionButton";
import { TagBadge } from "../../ui/TagBadge";

const VISIBLE_CATEGORIES = 3;

interface ServerCardProps {
  server: ModrinthServer;
  onStart: (server: ModrinthServer) => void;
}

function PlayerCount({ online }: { online: number | null }) {
  const { t, i18n } = useTranslation();
  return (
    <span className="ml-auto shrink-0 flex items-center gap-1.5 font-minecraft text-xs text-white/60">
      <span className={`w-2 h-2 rounded-full ${online === null ? "bg-white/25" : "bg-green-400"}`} />
      {online === null
        ? t("rail_widgets.quick_join.offline")
        : t("modrinth.servers.players", { players: online.toLocaleString(i18n.language) })}
    </span>
  );
}

export const ServerCard = memo(function ServerCard({ server, onStart }: ServerCardProps) {
  const { t } = useTranslation();
  const accent = useThemeStore((state) => state.accentColor.value);
  const version = recommendedVersion(server);
  const needsModpack = server.content.kind === "modpack";

  return (
    <div className="flex items-center gap-4 p-3 rounded-lg bg-black/20 border border-white/10 hover:border-white/20 transition-colors">
      <div
        className="w-20 h-20 shrink-0 rounded-md overflow-hidden border flex items-center justify-center"
        style={{ borderColor: `${accent}30`, backgroundColor: `${accent}10` }}
      >
        {server.icon_url ? (
          <img src={server.icon_url} alt="" loading="lazy" className="w-full h-full object-cover" />
        ) : (
          <Icon icon="solar:server-bold" className="w-8 h-8 text-white/40" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2 mb-1">
          <span className="font-minecraft text-lg text-white normal-case truncate">{server.name}</span>
          {server.author && (
            <span className="font-minecraft text-xs text-gray-400 truncate shrink-[9999]">
              {t("modrinth.by_author", { author: server.author })}
            </span>
          )}
          <PlayerCount online={server.players_online} />
        </div>
        <p className="font-minecraft text-xs text-gray-300 leading-tight line-clamp-2 min-h-[2rem] mb-2">{server.summary}</p>
        <div className="flex flex-wrap items-center gap-1 font-minecraft">
          {version && (
            <TagBadge size="sm" variant="info">
              {[needsModpack && server.loaders[0] ? loaderLabel(server.loaders[0]) : null, version].filter(Boolean).join(" ")}
            </TagBadge>
          )}
          {needsModpack && <TagBadge size="sm" variant="warning">{t("modrinth.servers.modpack")}</TagBadge>}
          {server.categories.slice(0, VISIBLE_CATEGORIES).map((category) => (
            <TagBadge key={category} size="sm">{category.replace(/-/g, " ")}</TagBadge>
          ))}
        </div>
      </div>

      <ActionButton
        label={t("server.join")}
        icon="solar:play-bold"
        variant="primary"
        size="sm"
        onClick={() => onStart(server)}
      />
    </div>
  );
});
