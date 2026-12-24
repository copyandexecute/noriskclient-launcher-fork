import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { cn } from "../../lib/utils";
import { loaderIcon } from "../../lib/loader-icon";
import { useThemeStore } from "../../store/useThemeStore";
import type { Profile } from "../../types/profile";
import { useRecentProfiles } from "../ads/widgets/useRecentProfiles";
import { SegmentedControl } from "../ui/SegmentedControl";
import { ProfileLaunchCard } from "./ProfileLaunchCard";
import { ServerLaunchCard } from "./ServerLaunchCard";

const FEATURED_SERVER = { address: "hugosmp.net", name: "HugoSMP.net" };
const QUICK_PROFILES = 3;

type DeckMode = "profile" | "server";

interface LaunchDeckProps {
  profile: Profile;
  onSelectProfile: (profile: Profile) => void;
}

export function LaunchDeck({ profile, onSelectProfile }: LaunchDeckProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const featureMode = useThemeStore((state) => state.featureMode);
  const setFeatureMode = useThemeStore((state) => state.setFeatureMode);

  return (
    <section className="relative z-20 flex w-full max-w-[860px] flex-col gap-2.5">
      <div className="flex items-end justify-between gap-3">
        <SegmentedControl<DeckMode>
          options={[
            { value: "profile", label: t("nav.profiles") },
            { value: "server", label: FEATURED_SERVER.name },
          ]}
          value={featureMode ? "server" : "profile"}
          onChange={(mode) => setFeatureMode(mode === "server")}
        />
        <QuickProfiles selectedId={profile.id} onSelect={onSelectProfile} />
      </div>
      {featureMode ? (
        <ServerLaunchCard
          serverAddress={FEATURED_SERVER.address}
          serverName={FEATURED_SERVER.name}
          profileId={profile.id}
          onMods={() => navigate(`/profilesv2/${profile.id}`)}
        />
      ) : (
        <ProfileLaunchCard profile={profile} />
      )}
    </section>
  );
}

function QuickProfiles({ selectedId, onSelect }: { selectedId: string; onSelect: (profile: Profile) => void }) {
  const recent = useRecentProfiles(QUICK_PROFILES);
  if (recent.length < 2) return null;
  return (
    <div className="flex gap-1.5">
      {recent.map((profile) => {
        const selected = profile.id === selectedId;
        return (
          <button
            key={profile.id}
            type="button"
            onClick={() => onSelect(profile)}
            title={`${profile.name} · ${profile.game_version}`}
            aria-label={profile.name}
            aria-pressed={selected}
            className={cn(
              "flex h-10 items-center gap-2 border bg-[#0d0d10] px-2.5 font-minecraft text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60",
              selected
                ? "border-[var(--accent)] text-white"
                : "border-white/10 text-white/60 hover:border-white/30 hover:text-white",
            )}
          >
            <img src={loaderIcon(profile.loader)} alt="" draggable={false} className="h-5 w-5 object-contain" />
            <span className="max-w-20 truncate">{profile.game_version}</span>
          </button>
        );
      })}
    </div>
  );
}
