import { useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { changeGroupChat, createGroupChat } from "../../../../services/chat-service";
import { useChatStore, type ComputedChat } from "../../../../store/chat-store";
import { useFriendsStore, type FriendsFriendUser } from "../../../../store/friends-store";
import { sameUuid } from "../../../../lib/uuid";
import { translateApiError } from "../../../../utils/nrc-error-translations";
import { Button } from "../../../ui/buttons/Button";
import { toast } from "../../../ui/GlobalToaster";
import { Modal } from "../../../ui/Modal";
import { PlayerAvatar } from "../PlayerAvatar";

const MAX_NAME = 48;

const nameFrom = (picked: FriendsFriendUser[], me: string) =>
  [me, ...picked.map((f) => f.username)].filter(Boolean).join(", ").slice(0, MAX_NAME);

export function FriendPickerModal({ chat, onClose }: { chat?: ComputedChat; onClose: () => void }) {
  const { t } = useTranslation();
  const friends = useFriendsStore((s) => s.friends);
  const me = useFriendsStore((s) => s.currentUser?.username ?? "");
  const openGroup = useFriendsStore((s) => s.openGroup);
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<FriendsFriendUser[]>([]);
  const [busy, setBusy] = useState(false);

  const free = friends.filter((f) => !chat?.members.some((member) => sameUuid(member, f.uuid)));
  const shown = free
    .filter((f) => f.username.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => a.username.localeCompare(b.username));
  const isPicked = (friend: FriendsFriendUser) => picked.some((f) => f.uuid === friend.uuid);
  const toggle = (friend: FriendsFriendUser) =>
    setPicked((current) => (isPicked(friend) ? current.filter((f) => f.uuid !== friend.uuid) : [...current, friend]));

  const save = async () => {
    setBusy(true);
    const members = picked.map((f) => f.uuid);
    try {
      if (chat) {
        await changeGroupChat(chat.id, { kind: "add", members });
        await useChatStore.getState().loadChats();
      } else {
        const created = await createGroupChat(name.trim() || nameFrom(picked, me), members);
        useChatStore.getState().addChat(created);
        openGroup(created.id);
      }
      onClose();
    } catch (e) {
      toast.error(translateApiError(e));
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fw-portal">
      <Modal
        title={t(chat ? "groups.add" : "groups.new")}
        titleIcon={<Icon icon="solar:users-group-rounded-bold" className="h-6 w-6" />}
        onClose={onClose}
        width="sm"
        contentClassName="p-5"
        footer={
          <div className="flex justify-end">
            <Button
              variant="flat"
              size="sm"
              onClick={() => void save()}
              disabled={busy || picked.length === 0}
              icon={<Icon icon={busy ? "svg-spinners:ring-resize" : "solar:users-group-rounded-bold"} className="h-4 w-4" />}
            >
              {t(chat ? "groups.add" : "groups.create")}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          {!chat && (
            <label className="fw-field">
              <Icon icon="solar:pen-linear" className="fw-faint h-4 w-4 shrink-0" />
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={picked.length ? nameFrom(picked, me) : t("groups.name")}
                aria-label={t("groups.name")}
                maxLength={MAX_NAME}
              />
            </label>
          )}
          <label className="fw-field">
            <Icon icon="solar:magnifer-linear" className="fw-faint h-4 w-4 shrink-0" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("friends.search_placeholder")} />
          </label>
          <div className="fw-scroll max-h-72 overflow-y-auto" role="group" aria-label={t("groups.add")}>
            {shown.map((friend) => (
              <button
                key={friend.uuid}
                type="button"
                role="checkbox"
                aria-checked={isPicked(friend)}
                className="fw-row"
                data-active={isPicked(friend)}
                onClick={() => toggle(friend)}
              >
                <PlayerAvatar uuid={friend.uuid} name={friend.username} size={28} status={friend.state} />
                <span className="fw-name fw-ink min-w-0 flex-1 truncate">{friend.username}</span>
                {isPicked(friend) && <Icon icon="solar:check-circle-bold" className="fw-accent h-5 w-5 shrink-0" />}
              </button>
            ))}
            {shown.length === 0 && (
              <p className="fw-meta fw-faint py-4 text-center">
                {free.length ? t("friends.no_search_results", { query: query.trim() }) : t("voice.invite_empty")}
              </p>
            )}
          </div>
        </div>
      </Modal>
    </div>,
    document.body,
  );
}
