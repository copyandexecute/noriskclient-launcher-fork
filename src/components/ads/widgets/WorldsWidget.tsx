import { useEffect, useMemo, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { useAsyncResource } from "../../../hooks/useAsyncResource";
import { useProfileLaunch } from "../../../hooks/useProfileLaunch";
import { getWorldsForProfile } from "../../../services/world-service";
import type { WorldInfo } from "../../../types/minecraft";
import { timeAgo } from "../../../utils/time-utils";
import { useRecentProfiles } from "./useRecentProfiles";
import { PixelImage, WidgetLoading, WidgetMessage, WidgetRow } from "./WidgetParts";

const VISIBLE_WORLDS = 6;
const NO_WORLDS: WorldInfo[] = [];

export function WorldsWidget() {
  const { t } = useTranslation();
  const [profile] = useRecentProfiles(1);
  const { data: saved, loading } = useAsyncResource(
    profile ? () => getWorldsForProfile(profile.id) : null,
    [profile?.id, profile?.last_played],
    NO_WORLDS,
  );
  const worlds = useMemo(
    () => [...saved].sort((a, b) => (b.last_played ?? 0) - (a.last_played ?? 0)).slice(0, VISIBLE_WORLDS),
    [saved],
  );
  const { handleQuickPlayLaunch, isLaunching, statusMessage } = useProfileLaunch({ profileId: profile?.id ?? "" });
  const [opening, setOpening] = useState<string | null>(null);

  useEffect(() => {
    if (!isLaunching) setOpening(null);
  }, [isLaunching]);

  if (!profile) return <WidgetMessage icon="solar:planet-bold" text={t("rail_widgets.no_profile")} />;
  if (loading) return <WidgetLoading />;
  if (worlds.length === 0) return <WidgetMessage icon="solar:planet-bold" text={t("rail_widgets.worlds.empty")} />;

  return (
    <div className="flex flex-col gap-0.5">
      {worlds.map((world) => {
        const launching = isLaunching && opening === world.folder_name;
        return (
          <WidgetRow
            key={world.folder_name}
            media={
              <div className="w-full h-full flex items-center justify-center bg-black/40">
                {world.icon_path ? (
                  <PixelImage src={convertFileSrc(world.icon_path)} />
                ) : (
                  <Icon icon="solar:planet-bold" className="w-4 h-4 text-white/40" />
                )}
              </div>
            }
            title={world.display_name || world.folder_name}
            subtitle={launching ? statusMessage || t("profiles.card.starting") : timeAgo(world.last_played)}
            launchable
            launching={launching}
            disabled={isLaunching}
            onClick={() => {
              setOpening(world.folder_name);
              void handleQuickPlayLaunch(world.folder_name);
            }}
          />
        );
      })}
    </div>
  );
}
