import { useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import type { ComputedChat } from "../../../../store/chat-store";
import { isMobile } from "../../../../lib/platform";
import { cn } from "../../../../lib/utils";
import { Modal } from "../../../ui/Modal";
import { CallButton } from "../../../voice/CallButton";
import { useChatCallState } from "../../../voice/hooks";
import { BackButton } from "../BackButton";
import { GroupAvatar } from "./GroupAvatar";
import { GroupMembers } from "./GroupMembers";
import { useGroupActions } from "./useGroupActions";
import "../../../voice/voice-call.css";

export function GroupHeader({ chat, withRail }: { chat: ComputedChat; withRail: boolean }) {
  const { t } = useTranslation();
  const [membersOpen, setMembersOpen] = useState(false);
  const { busy, toggleMute } = useGroupActions(chat);
  const { shown: inCall, ringing } = useChatCallState(chat.id);
  const name = chat.name ?? "";
  const muteLabel = t(chat.muted ? "groups.unmute" : "groups.mute");

  return (
    <header
      className={cn("vc-header fw-line-b relative z-10 flex h-14 shrink-0 items-center gap-3 px-5", inCall && "vc-surface")}
      data-call={inCall}
      data-phone={isMobile}
      style={inCall ? undefined : { backgroundColor: "var(--fw-bg)" }}
    >
      <BackButton />
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-3 bg-transparent text-left"
        onClick={() => setMembersOpen(true)}
        disabled={withRail}
      >
        <GroupAvatar chat={chat} size={32} />
        <span className="min-w-0 flex-1">
          <span className="fw-name-lg fw-ink block truncate">{name}</span>
          {inCall ? (
            <span className="fw-meta flex items-center gap-1.5 truncate text-[var(--fw-success)]">
              <Icon icon="solar:phone-calling-bold" className="h-3.5 w-3.5 shrink-0" />
              {ringing ? t("voice.calling") : t("voice.in_call")}
            </span>
          ) : (
            <span className="fw-meta fw-faint block truncate">{t("groups.members", { count: chat.members.length })}</span>
          )}
        </span>
      </button>
      <div className="flex items-center gap-0.5">
        <CallButton partner={chat.id} name={name} />
        <button
          type="button"
          className="fw-icon-btn"
          data-active={!chat.muted}
          onClick={() => void toggleMute()}
          disabled={busy}
          title={muteLabel}
          aria-label={muteLabel}
        >
          <Icon icon={chat.muted ? "solar:bell-off-bold" : "solar:bell-bing-bold"} className="h-4 w-4" />
        </button>
        {!withRail && (
          <button
            type="button"
            className="fw-icon-btn"
            onClick={() => setMembersOpen(true)}
            title={t("groups.members_title")}
            aria-label={t("groups.members_title")}
          >
            <Icon icon="solar:users-group-rounded-bold" className="h-4 w-4" />
          </button>
        )}
      </div>
      {membersOpen && !withRail &&
        createPortal(
          <div className="fw-portal">
            <Modal title={name} onClose={() => setMembersOpen(false)} width="sm" contentClassName="p-5">
              <GroupMembers chat={chat} />
            </Modal>
          </div>,
          document.body,
        )}
    </header>
  );
}
