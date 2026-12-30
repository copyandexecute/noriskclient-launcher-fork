import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { accountDisplayName } from "../../lib/account";
import { useWindowScale } from "../../hooks/useWindowScale";
import { useMinecraftAuthStore } from "../../store/minecraft-auth-store";
import { useProfileStore } from "../../store/profile-store";
import { setDiscordState } from "../../utils/discordRpc";
import { RailPanel } from "../ads/AdRail";
import { PlayRetroGrid } from "../effects/PlayRetroGrid";
import { LaunchDeck } from "../launcher/LaunchDeck";
import { PLAY_RIG_OUTLINE, PlayerRig } from "../launcher/PlayerRig";
import { VersionBackdrop } from "../launcher/VersionBackdrop";
import { NewsSection } from "../news/NewsSection";
import { ErrorMessage } from "../ui/ErrorMessage";
import { ReferralBanner } from "../ui/ReferralBanner";

const MAX_RIG_SCALE = 1.6;

export function PlayTab() {
  const { t } = useTranslation();
  const { profiles, selectedProfile, loading, error, setSelectedProfile } = useProfileStore();
  const activeAccount = useMinecraftAuthStore((state) => state.activeAccount);
  const rigScale = useWindowScale(MAX_RIG_SCALE);
  const profile = profiles.find((entry) => entry.id === selectedProfile?.id) ?? profiles[0];

  useEffect(() => { setDiscordState("Idling"); }, []);

  useEffect(() => {
    if (!selectedProfile && profiles.length > 0) setSelectedProfile(profiles[0]);
  }, [selectedProfile, profiles, setSelectedProfile]);

  return (
    <div className="relative flex h-full flex-col items-center justify-end p-3">
      <PlayRetroGrid
        className="pointer-events-none absolute inset-y-0 left-0"
        style={{ right: "calc(-1 * var(--ad-rail-width, 0px))" }}
      />
      {profile && <VersionBackdrop version={profile.game_version} />}

      <div className="absolute left-3 top-3 z-30">
        <ReferralBanner />
      </div>

      {error && !loading && (
        <div className="relative z-30">
          <ErrorMessage message={error || t("common.unknown_error")} />
        </div>
      )}

      <div className="relative z-10 -mb-14">
        <PlayerRig
          playerName={activeAccount ? accountDisplayName(activeAccount) : undefined}
          outline={PLAY_RIG_OUTLINE}
          scale={rigScale}
        />
      </div>

      {profile && <LaunchDeck profile={profile} onSelectProfile={setSelectedProfile} />}

      <RailPanel>
        <NewsSection />
      </RailPanel>
    </div>
  );
}
