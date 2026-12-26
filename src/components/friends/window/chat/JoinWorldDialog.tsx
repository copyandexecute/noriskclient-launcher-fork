import { useEffect, useMemo, useState } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { useAsyncResource } from "../../../../hooks/useAsyncResource";
import { useProfileLaunch } from "../../../../hooks/useProfileLaunch";
import { profilesForVersion } from "../../../../lib/hosted-world";
import { pingMinecraftServer } from "../../../../services/world-service";
import { useProfileStore } from "../../../../store/profile-store";
import type { ServerPingInfo } from "../../../../types/minecraft";
import { sortRecentFirst } from "../../../../utils/profile-sort";
import { ProfilePickerGrid } from "../../../profiles/ProfilePickerGrid";
import { Button } from "../../../ui/buttons/Button";
import { Modal } from "../../../ui/Modal";
import { PLAIN_TEXT } from "../../../ui/typography";

export function JoinWorldDialog({ address, onClose }: { address: string; onClose: () => void }) {
  const { t } = useTranslation();
  const profiles = useProfileStore((s) => s.profiles);
  const loadingProfiles = useProfileStore((s) => s.loading);
  const lastPlayedProfileId = useProfileStore((s) => s.lastPlayedProfileId);
  const { data: ping, loading: searching } = useAsyncResource<ServerPingInfo | null>(
    () => pingMinecraftServer(address),
    [address],
    null,
  );
  const [pickedId, setPickedId] = useState<string | null>(null);

  useEffect(() => void useProfileStore.getState().fetchProfiles(), []);

  const reachable = !!ping && !ping.error;
  const version = reachable ? ping.version_name : null;
  const shown = useMemo(
    () => profilesForVersion(sortRecentFirst(profiles, lastPlayedProfileId), version),
    [profiles, lastPlayedProfileId, version],
  );
  const selected = shown.find((profile) => profile.id === pickedId) ?? shown[0] ?? null;
  const { handleQuickPlayLaunch, isLaunching, statusMessage } = useProfileLaunch({
    profileId: selected?.id ?? "",
    onLaunchSuccess: onClose,
  });

  const join = (profileId: string) => {
    setPickedId(profileId);
    void handleQuickPlayLaunch(undefined, address);
  };

  const worldInfo = () => {
    if (searching) return t("chat.world_searching");
    if (!reachable) return t("chat.world_unreachable");
    return version && t("chat.world_version", { version });
  };

  return (
    <Modal
      title={t("chat.join_world")}
      titleIcon={<Icon icon="solar:planet-bold" className="h-5 w-5" />}
      titleClassName={PLAIN_TEXT}
      onClose={onClose}
      width="md"
      footer={
        <div className="flex items-center justify-end gap-2">
          {isLaunching && statusMessage && (
            <span className="min-w-0 flex-1 truncate font-minecraft text-sm text-white/60">{statusMessage}</span>
          )}
          <Button
            variant="flat"
            size="sm"
            className={PLAIN_TEXT}
            disabled={!selected}
            onClick={() => selected && join(selected.id)}
            icon={<Icon icon={isLaunching ? "solar:stop-bold" : "solar:play-bold"} className="h-4 w-4" />}
          >
            {t(isLaunching ? "server.stop" : "server.join")}
          </Button>
        </div>
      }
    >
      <div className="space-y-4 p-6 font-minecraft normal-case">
        <p className="text-sm text-white/70">{worldInfo()}</p>
        {shown.length > 0 ? (
          <ProfilePickerGrid
            profiles={shown}
            lastPlayedProfileId={lastPlayedProfileId}
            selectedId={selected?.id ?? null}
            onSelect={(profile) => setPickedId(profile.id)}
            disabled={isLaunching}
            listClassName="max-h-[260px] grid-cols-1 sm:grid-cols-2"
          />
        ) : (
          !loadingProfiles && <p className="py-6 text-center text-sm text-white/50">{t("chat.world_no_profile")}</p>
        )}
        {selected && version && selected.game_version !== version && (
          <p className="text-sm text-yellow-400">{t("chat.world_other_version")}</p>
        )}
      </div>
    </Modal>
  );
}
