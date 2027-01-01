import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import { Icon } from "@iconify/react";
import { useProfileLaunch } from "../../../hooks/useProfileLaunch";
import { installServerModpack } from "../../../lib/install-server-modpack";
import { packModsFor } from "../../../lib/pack-preview-order";
import { fitsServer, fittingProfiles, hasOtherPackVersion, recommendedVersion } from "../../../lib/server-profiles";
import { useProfileStore } from "../../../store/profile-store";
import type { ModrinthServer } from "../../../types/modrinth-servers";
import { parseErrorMessage } from "../../../utils/error-utils";
import { sortRecentFirst } from "../../../utils/profile-sort";
import { useDefaultNoriskPack } from "../../profiles/NoriskChoice";
import { ProfilePickerGrid } from "../../profiles/ProfilePickerGrid";
import { Button } from "../../ui/buttons/Button";
import { Modal } from "../../ui/Modal";
import { PLAIN_TEXT } from "../../ui/typography";

const NEW_PROFILE_LOADER = "fabric";

interface ServerStartDialogProps {
  server: ModrinthServer;
  onClose: () => void;
}

export function ServerStartDialog({ server, onClose }: ServerStartDialogProps) {
  const { t } = useTranslation();
  const profiles = useProfileStore((state) => state.profiles);
  const lastPlayedProfileId = useProfileStore((state) => state.lastPlayedProfileId);
  const { packId, packs } = useDefaultNoriskPack();
  const sorted = useMemo(() => sortRecentFirst(profiles, lastPlayedProfileId), [profiles, lastPlayedProfileId]);
  const fitting = useMemo(() => fittingProfiles(sorted, server), [sorted, server]);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [preparing, setPreparing] = useState(false);

  const selected = sorted.find((profile) => profile.id === pickedId) ?? fitting[0] ?? null;
  const { handleQuickPlayLaunch, isLaunching, statusMessage } = useProfileLaunch({
    profileId: selected?.id ?? "",
    onLaunchSuccess: onClose,
  });

  const { content } = server;
  const version = recommendedVersion(server);
  const shown = showAll ? sorted : fitting;
  const busy = preparing || isLaunching;

  const createProfile = (gameVersion: string) => {
    const pack = packId ? packs[packId] : undefined;
    const packHasMods = packModsFor(pack?.mods ?? [], gameVersion, NEW_PROFILE_LOADER).length > 0;
    return useProfileStore.getState().createProfile({
      name: server.name,
      game_version: gameVersion,
      loader: NEW_PROFILE_LOADER,
      selected_norisk_pack_id: packId && packHasMods ? packId : undefined,
    });
  };

  const prepareProfile = async () => {
    setPreparing(true);
    try {
      if (content.kind === "modpack") {
        const profileId = await installServerModpack(server, content);
        if (!profileId) return;
        await useProfileStore.getState().fetchProfiles();
        setPickedId(profileId);
      } else if (version) {
        setPickedId(await createProfile(version));
      }
    } catch (error) {
      toast.error(t("content.install.create_profile_failed", { error: parseErrorMessage(error) }));
    } finally {
      setPreparing(false);
    }
  };

  const prepareLabel =
    content.kind === "modpack" ? t("modrinth.servers.install_pack") : t("modrinth.servers.new_profile", { version });

  return (
    <Modal
      title={t("modrinth.servers.join_title", { name: server.name })}
      titleIcon={<Icon icon="solar:server-bold" className="w-5 h-5" />}
      titleClassName={PLAIN_TEXT}
      onClose={onClose}
      width="md"
      footer={
        <div className="flex items-center justify-end gap-2">
          {isLaunching && statusMessage && (
            <span className="flex-1 min-w-0 truncate font-minecraft text-sm text-white/60">{statusMessage}</span>
          )}
          <Button
            variant={selected ? "secondary" : "flat"}
            size="sm"
            className={PLAIN_TEXT}
            disabled={busy || (content.kind === "vanilla" && !version)}
            onClick={prepareProfile}
            icon={<Icon icon={preparing ? "svg-spinners:ring-resize" : "solar:download-minimalistic-bold"} className="w-4 h-4" />}
          >
            {prepareLabel}
          </Button>
          {selected && (
            <Button
              variant="flat"
              size="sm"
              className={PLAIN_TEXT}
              disabled={preparing}
              onClick={() => handleQuickPlayLaunch(undefined, server.address)}
              icon={<Icon icon={isLaunching ? "solar:stop-bold" : "solar:play-bold"} className="w-4 h-4" />}
            >
              {isLaunching ? t("server.stop") : t("server.join")}
            </Button>
          )}
        </div>
      }
    >
      <div className="p-6 space-y-4 font-minecraft normal-case">
        {content.kind === "modpack" ? (
          <p className="text-sm text-white/70">{t("modrinth.servers.needs_pack", { name: content.project_name ?? server.name })}</p>
        ) : (
          version && <p className="text-sm text-white/70">{t("modrinth.servers.needs_version", { version })}</p>
        )}
        {shown.length > 0 ? (
          <ProfilePickerGrid
            profiles={shown}
            lastPlayedProfileId={lastPlayedProfileId}
            selectedId={selected?.id ?? null}
            onSelect={(profile) => setPickedId(profile.id)}
            disabled={busy}
            listClassName="max-h-[280px]"
          />
        ) : (
          <p className="py-6 text-center text-sm text-white/50">{t("modrinth.servers.no_profile")}</p>
        )}
        {selected && !fitsServer(selected, server) && (
          <p className="text-sm text-yellow-400">{t("modrinth.servers.may_not_fit")}</p>
        )}
        {selected && hasOtherPackVersion(selected, server) && (
          <p className="text-sm text-yellow-400">{t("modrinth.servers.other_pack_version")}</p>
        )}
        {sorted.length > fitting.length && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setShowAll((current) => !current)}
            className="text-sm text-white/50 hover:text-white underline underline-offset-4 disabled:opacity-50"
          >
            {showAll ? t("modrinth.servers.show_fitting") : t("modrinth.servers.show_all")}
          </button>
        )}
      </div>
    </Modal>
  );
}
