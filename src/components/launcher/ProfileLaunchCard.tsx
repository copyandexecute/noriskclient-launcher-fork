import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Icon } from "@iconify/react";
import { cn } from "../../lib/utils";
import { useProfileLaunch } from "../../hooks/useProfileLaunch";
import { loaderIcon } from "../../lib/loader-icon";
import { LaunchState } from "../../store/launch-state-store";
import type { Profile } from "../../types/profile";
import { formatPlaytime, formatRelativeTime } from "../../utils/format-relative-time";
import { ProfileIconV2 } from "../profiles/ProfileIconV2";
import { DeckLaunchButton, LaunchDeckShell } from "./LaunchDeckShell";
import { RolloutIndicator } from "./RolloutIndicator";

export function ProfileLaunchCard({ profile }: { profile: Profile }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isLaunching, statusMessage, launchState, handleLaunch } = useProfileLaunch({ profileId: profile.id });

  const failed = !isLaunching && launchState === LaunchState.ERROR && Boolean(statusMessage);
  const status = failed ? t("launch.failed_short") : isLaunching ? statusMessage || t("launch.launching") : statusMessage;

  return (
    <div className="relative">
      <LaunchDeckShell
        launching={isLaunching}
        media={<ProfileIconV2 profile={profile} size="md" />}
        actions={
          <DeckLaunchButton
            label={t("nav.play")}
            stopLabel={t("server.stop")}
            launching={isLaunching}
            onClick={() => void handleLaunch()}
          />
        }
      >
        <button
          type="button"
          onClick={() => navigate("/profiles")}
          disabled={isLaunching}
          aria-label={`${profile.name}, ${t("launcher.select_version")}`}
          className="group flex w-full min-w-0 flex-col gap-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <span className="flex w-full min-w-0 items-center gap-2">
            <span className="truncate font-smallcaps text-2xl leading-none text-white" title={profile.name}>
              {profile.name}
            </span>
            <Icon
              icon="solar:alt-arrow-down-bold"
              className="h-4 w-4 shrink-0 text-white/50 transition-colors group-hover:text-white"
            />
          </span>
          {status ? (
            <span
              className={cn("w-full truncate font-minecraft text-xs", failed ? "text-red-400" : "text-white/80")}
              title={statusMessage ?? undefined}
            >
              {status}
            </span>
          ) : (
            <ProfileFacts profile={profile} />
          )}
        </button>
      </LaunchDeckShell>
      <div className="absolute -right-2 -top-2 z-10 h-7 w-7">
        <RolloutIndicator />
      </div>
    </div>
  );
}

function ProfileFacts({ profile }: { profile: Profile }) {
  return (
    <span className="flex w-full items-center gap-3 overflow-hidden whitespace-nowrap font-minecraft text-xs normal-case text-white/60">
      <span className="flex items-center gap-1.5 capitalize">
        <img src={loaderIcon(profile.loader)} alt="" draggable={false} className="h-4 w-4 object-contain" />
        {profile.loader} {profile.game_version}
      </span>
      {profile.last_played && <Fact icon="solar:clock-circle-bold" value={formatRelativeTime(profile.last_played)} />}
      {Boolean(profile.playtime_seconds) && (
        <Fact icon="solar:hourglass-bold" value={formatPlaytime(profile.playtime_seconds)} />
      )}
    </span>
  );
}

function Fact({ icon, value }: { icon: string; value: string }) {
  return (
    <span className="flex items-center gap-1">
      <Icon icon={icon} className="h-3 w-3 shrink-0" />
      {value}
    </span>
  );
}
