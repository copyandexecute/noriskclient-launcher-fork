import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "@iconify/react";
import {
  deleteSharedPack,
  inviteToSharedPack,
  removeSharedPackMember,
  shareProfileAsPack,
} from "../../services/shared-pack-service";
import { useConfirmDialog } from "../../hooks/useConfirmDialog";
import { useMinecraftAuthStore } from "../../store/minecraft-auth-store";
import { useSharedPacksStore } from "../../store/shared-packs-store";
import type { Profile } from "../../types/profile";
import type { SharedPack, SharedPackMember } from "../../types/shared-packs";
import { translateApiError } from "../../utils/nrc-error-translations";
import { AccountAvatar } from "../account/AccountAvatar";
import { AccentButton } from "../ui/AccentButton";
import { toast } from "../ui/GlobalToaster";
import { SearchStyleInput } from "../ui/Input";

export function MembersTab({ profile }: { profile: Profile }) {
  const pack = useSharedPacksStore((state) => state.packs.find((pack) => pack.profileId === profile.id));
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<void>): Promise<boolean> => {
    setBusy(true);
    try {
      await action();
      await useSharedPacksStore.getState().sync();
      return true;
    } catch (error) {
      toast.error(translateApiError(error));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto custom-scrollbar p-5 font-minecraft normal-case">
      {pack ? <Members pack={pack} busy={busy} run={run} /> : <ShareIntro busy={busy} onShare={() => void run(() => shareProfileAsPack(profile.id))} />}
    </div>
  );
}

function ShareIntro({ busy, onShare }: { busy: boolean; onShare: () => void }) {
  const { t } = useTranslation();
  const signedIn = useMinecraftAuthStore((state) => !!state.activeAccount);
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-14 text-center">
      <Icon icon="solar:users-group-rounded-bold" className="h-12 w-12 text-white/40" />
      <div className="text-lg text-white">{t("shared_packs.share_title")}</div>
      <p className="text-sm leading-relaxed text-white/60">{t("shared_packs.share_hint")}</p>
      <AccentButton className="w-auto" disabled={busy || !signedIn} onClick={onShare}>
        {t("shared_packs.share")}
      </AccentButton>
    </div>
  );
}

interface MembersProps {
  pack: SharedPack;
  busy: boolean;
  run: (action: () => Promise<void>) => Promise<boolean>;
}

function Members({ pack, busy, run }: MembersProps) {
  const { t } = useTranslation();
  const account = useMinecraftAuthStore((state) => state.activeAccount?.id);
  const { confirm, confirmDialog } = useConfirmDialog();
  const [username, setUsername] = useState("");
  const isOwner = pack.members.some((member) => member.owner && member.uuid === account);

  const canInvite = !busy && username.trim() !== "";
  const invite = async () => {
    if (canInvite && (await run(() => inviteToSharedPack(pack.id, username.trim())))) setUsername("");
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void invite();
  };

  const leave = async () => {
    const action = isOwner ? "stop_sharing" : "leave";
    const confirmed = await confirm({
      title: t(`shared_packs.${action}`),
      message: t(`shared_packs.${action}_confirm`),
      confirmText: t(`shared_packs.${action}`),
      type: "danger",
    });
    if (confirmed) await run(() => (isOwner ? deleteSharedPack(pack.id) : removeSharedPackMember(pack.id, account!)));
  };

  return (
    <div className="space-y-5">
      {pack.otherVersion && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          {t("shared_packs.other_version", { version: pack.gameVersion, loader: pack.loader })}
        </p>
      )}
      <form onSubmit={submit} className="flex items-center gap-3">
        <SearchStyleInput
          icon="solar:user-plus-bold"
          value={username}
          maxLength={16}
          onChange={(event) => setUsername(event.target.value)}
          placeholder={t("shared_packs.username")}
        />
        <AccentButton className="w-auto" disabled={!canInvite} onClick={() => void invite()}>
          {t("shared_packs.invite")}
        </AccentButton>
      </form>
      <div className="space-y-2">
        {pack.members.map((member) => (
          <MemberRow
            key={member.uuid}
            member={member}
            onRemove={isOwner && !member.owner ? () => void run(() => removeSharedPackMember(pack.id, member.uuid)) : undefined}
          />
        ))}
      </div>
      <p className="text-xs leading-relaxed text-white/45">
        {t("shared_packs.sync_hint")}
        {pack.localMods > 0 && ` ${t("shared_packs.local_mods", { count: pack.localMods })}`}
      </p>
      <button type="button" disabled={busy} onClick={() => void leave()} className="text-sm text-rose-300 transition-colors hover:text-rose-200">
        {t(isOwner ? "shared_packs.stop_sharing" : "shared_packs.leave")}
      </button>
      {confirmDialog}
    </div>
  );
}

function MemberRow({ member, onRemove }: { member: SharedPackMember; onRemove?: () => void }) {
  const { t } = useTranslation();
  const role = member.owner ? "owner" : member.accepted ? "member" : "pending";
  return (
    <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-black/30 px-4 py-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded bg-black/40">
        <AccountAvatar uuid={member.uuid} name={member.name} />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm text-white">{member.name}</span>
      <span className="text-xs text-white/50">{t(`shared_packs.role.${role}`)}</span>
      {onRemove && (
        <button type="button" title={t("shared_packs.remove")} onClick={onRemove} className="text-white/40 transition-colors hover:text-rose-300">
          <Icon icon="solar:close-circle-bold" className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}
