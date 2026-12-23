import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { worldKey, type PlayedProfile } from "../../lib/play-statistics";
import { usePlayStatisticsStore } from "../../store/play-statistics-store";
import type { PlayedWorld } from "../../types/play-statistics";
import { RailIntro } from "../ads/RailIntro";
import { Checkbox } from "../ui/Checkbox";

interface StatisticsFilterPanelProps {
  profiles: PlayedProfile[];
  worlds: PlayedWorld[];
}

export function StatisticsFilterPanel({ profiles, worlds }: StatisticsFilterPanelProps) {
  const { t } = useTranslation();
  const { excludedProfiles, excludedWorlds, toggleProfile, toggleWorld } = usePlayStatisticsStore();
  const sorted = useMemo(() => [...profiles].sort((a, b) => a.name.localeCompare(b.name)), [profiles]);

  return (
    <div className="flex flex-col gap-4 px-1 pt-1 font-minecraft normal-case select-none">
      <RailIntro title={t("statistics.filter")} description={t("statistics.filter_hint")} />
      <div className="space-y-3">
        {sorted.map((profile) => {
          const counted = !excludedProfiles.includes(profile.id);
          return (
            <div key={profile.id} className="space-y-2">
              <FilterRow label={profile.name} checked={counted} onToggle={() => toggleProfile(profile.id)} />
              {counted &&
                worlds
                  .filter((world) => world.profileId === profile.id)
                  .map((world) => (
                    <div key={world.folder} className="pl-6">
                      <FilterRow
                        label={world.name}
                        checked={!excludedWorlds.includes(worldKey(world))}
                        onToggle={() => toggleWorld(worldKey(world))}
                      />
                    </div>
                  ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FilterRow({ label, checked, onToggle }: { label: string; checked: boolean; onToggle: () => void }) {
  return <Checkbox size="xs" labelFont="font-minecraft normal-case break-all text-sm" label={label} checked={checked} onChange={onToggle} />;
}
