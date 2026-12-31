import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useConfirmDialog } from "../../../../hooks/useConfirmDialog";
import { changeGroupChat, type GroupChange } from "../../../../services/chat-service";
import { memberName, useChatStore, type ComputedChat } from "../../../../store/chat-store";
import { translateApiError } from "../../../../utils/nrc-error-translations";
import { toast } from "../../../ui/GlobalToaster";

export function useGroupActions(chat: ComputedChat) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const { confirm, confirmDialog } = useConfirmDialog();
  const name = chat.name ?? "";

  const change = async (next: GroupChange) => {
    setBusy(true);
    try {
      await changeGroupChat(chat.id, next);
      await useChatStore.getState().loadChats();
    } catch (e) {
      toast.error(translateApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const confirmed = (title: string, confirmText: string, message?: string) =>
    confirm({ title, message, confirmText, cancelText: t("common.cancel"), type: "danger", icon: "solar:users-group-rounded-bold" });

  return {
    busy,
    confirmDialog,
    toggleMute: () => change({ kind: "mute", muted: !chat.muted }),
    rename: async () => {
      const next = await confirm({
        title: t("groups.rename"),
        type: "input",
        inputLabel: t("groups.name"),
        inputInitialValue: name,
        inputRequired: true,
        confirmText: t("common.save"),
        cancelText: t("common.cancel"),
        icon: "solar:pen-bold",
      });
      if (typeof next === "string" && next.trim() !== name) await change({ kind: "rename", name: next.trim() });
    },
    remove: async (member: string) => {
      const who = memberName(chat, member);
      if (await confirmed(t("groups.remove_title", { name: who }), t("groups.remove", { name: who }))) await change({ kind: "remove", member });
    },
    leave: async () => {
      if (await confirmed(t("groups.leave_title", { name }), t("groups.leave"), t("groups.leave_body"))) await change({ kind: "leave" });
    },
  };
}
