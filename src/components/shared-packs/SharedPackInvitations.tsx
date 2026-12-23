import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Icon } from "@iconify/react";
import { acceptSharedPack, deleteSharedPack, removeSharedPackMember } from "../../services/shared-pack-service";
import { useMinecraftAuthStore } from "../../store/minecraft-auth-store";
import { useProfileStore } from "../../store/profile-store";
import { invitationFrom, packsWithoutProfile, useSharedPacksStore } from "../../store/shared-packs-store";
import { useThemeStore } from "../../store/useThemeStore";
import type { SharedPack } from "../../types/shared-packs";
import { translateApiError } from "../../utils/nrc-error-translations";
import { toast } from "../ui/GlobalToaster";
import { AccentButton } from "../ui/AccentButton";

export function SharedPackInvitations() {
  const packs = useSharedPacksStore((state) => state.packs);
  return packsWithoutProfile(packs).map((pack) => <Invitation key={pack.id} pack={pack} />);
}

function Invitation({ pack }: { pack: SharedPack }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const accent = useThemeStore((state) => state.accentColor.value);
  const account = useMinecraftAuthStore((state) => state.activeAccount?.id);
  const [busy, setBusy] = useState(false);

  const answer = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      toast.error(translateApiError(error));
    } finally {
      await useSharedPacksStore.getState().sync();
      setBusy(false);
    }
  };

  const isOwner = pack.members.some((member) => member.owner && member.uuid === account);
  const decline = () => answer(() => (isOwner ? deleteSharedPack(pack.id) : removeSharedPackMember(pack.id, account!)));

  const accept = () =>
    answer(async () => {
      const profileId = await acceptSharedPack(pack.id);
      await useProfileStore.getState().fetchProfiles();
      navigate(`/profiles/${profileId}`);
    });

  return (
    <div
      className="mb-4 flex items-center gap-4 rounded-lg border bg-black/30 px-4 py-3 font-minecraft normal-case"
      style={{ borderColor: `${accent}80` }}
    >
      <Icon icon="solar:users-group-rounded-bold" className="h-7 w-7 shrink-0" style={{ color: accent }} />
      <div className="min-w-0 flex-1">
        <div className="text-sm text-white">
          {t(pack.joined ? "shared_packs.without_profile" : "shared_packs.invited", { name: invitationFrom(pack), pack: pack.name })}
        </div>
        <div className="text-xs text-white/50">
          {t("shared_packs.invitation_details", { version: pack.gameVersion, loader: pack.loader, count: pack.mods.length })}
        </div>
      </div>
      <AccentButton className="w-auto" disabled={busy} onClick={() => void accept()}>
        {t(pack.joined ? "shared_packs.create_profile" : "common.accept")}
      </AccentButton>
      <button
        type="button"
        disabled={busy || !account}
        onClick={() => void decline()}
        className="text-sm text-white/50 transition-colors hover:text-white disabled:opacity-40"
      >
        {t(!pack.joined ? "shared_packs.decline" : isOwner ? "shared_packs.stop_sharing" : "shared_packs.leave")}
      </button>
    </div>
  );
}
