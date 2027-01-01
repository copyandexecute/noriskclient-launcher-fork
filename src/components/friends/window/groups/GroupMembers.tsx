import { useState } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { memberName, type ComputedChat } from "../../../../store/chat-store";
import { useFriendsStore } from "../../../../store/friends-store";
import { sameUuid } from "../../../../lib/uuid";
import { PlayerAvatar } from "../PlayerAvatar";
import { isOnlineState } from "../status";
import { FriendPickerModal } from "./FriendPickerModal";
import { useGroupActions } from "./useGroupActions";

export function GroupMembers({ chat }: { chat: ComputedChat }) {
  const { t } = useTranslation();
  const me = useFriendsStore((s) => s.currentUser?.uuid);
  const friends = useFriendsStore((s) => s.friends);
  const [adding, setAdding] = useState(false);
  const { busy, rename, remove, leave, confirmDialog } = useGroupActions(chat);
  const isOwner = sameUuid(chat.owner, me);

  const people = chat.members
    .map((uuid) => ({ uuid, name: memberName(chat, uuid), friend: friends.find((f) => sameUuid(f.uuid, uuid)) }))
    .sort((a, b) => Number(!!b.friend && isOnlineState(b.friend.state)) - Number(!!a.friend && isOnlineState(a.friend.state)) || a.name.localeCompare(b.name));

  return (
    <section>
      <p className="fw-label mb-2">
        {t("groups.members_title")} <span className="fw-num">{chat.members.length}</span>
      </p>
      <ul>
        {people.map(({ uuid, name, friend }) => (
          <li key={uuid} className="flex min-h-10 items-center gap-2.5 px-1 py-1">
            <PlayerAvatar uuid={uuid} name={name} size={28} status={friend?.state} />
            <span className="fw-name fw-ink min-w-0 flex-1 truncate">{name}</span>
            {sameUuid(uuid, chat.owner) && (
              <Icon icon="solar:crown-bold" className="fw-accent h-4 w-4 shrink-0" aria-label={t("groups.owner")} />
            )}
            {isOwner && !sameUuid(uuid, me) && (
              <button
                type="button"
                className="fw-icon-btn"
                disabled={busy}
                onClick={() => void remove(uuid)}
                title={t("groups.remove", { name })}
                aria-label={t("groups.remove", { name })}
              >
                <Icon icon="solar:user-minus-bold" className="h-4 w-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-col gap-1.5">
        <button type="button" className="fw-btn fw-btn-ghost" disabled={busy} onClick={() => setAdding(true)}>
          <Icon icon="solar:user-plus-bold" className="h-4 w-4" />
          {t("groups.add")}
        </button>
        {isOwner && (
          <button type="button" className="fw-btn fw-btn-ghost" disabled={busy} onClick={() => void rename()}>
            <Icon icon="solar:pen-bold" className="h-4 w-4" />
            {t("groups.rename")}
          </button>
        )}
        <button type="button" className="fw-btn fw-btn-danger" disabled={busy} onClick={() => void leave()}>
          <Icon icon="solar:logout-2-bold" className="h-4 w-4" />
          {t("groups.leave")}
        </button>
      </div>
      {adding && <FriendPickerModal chat={chat} onClose={() => setAdding(false)} />}
      {confirmDialog}
    </section>
  );
}
