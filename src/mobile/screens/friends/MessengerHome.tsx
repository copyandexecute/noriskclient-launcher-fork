import { memo, useMemo, useState } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { Virtuoso } from "react-virtuoso";
import { useFriendsStore, type FriendsFriendUser } from "../../../store/friends-store";
import { messageTime, useChatStore, type ComputedChat } from "../../../store/chat-store";
import { buildPeopleSections, rowKey, type SectionKey, type SectionRow } from "../../../components/friends/window/people-sections";
import { PlayerAvatar } from "../../../components/friends/window/PlayerAvatar";
import { CountBadge } from "../../../components/friends/window/CountBadge";
import { isOnlineState, presenceText } from "../../../components/friends/window/status";
import { formatListStamp } from "../../../components/friends/window/time";
import { lastMessageText, lastSender } from "../../../components/friends/window/chat/last-message";
import { useChatCapabilities } from "../../../components/friends/window/chat/useChatCapabilities";
import { FriendPickerModal } from "../../../components/friends/window/groups/FriendPickerModal";
import { GroupAvatar } from "../../../components/friends/window/groups/GroupAvatar";
import { CallIndicator } from "../../../components/voice/CallIndicator";
import { tapHaptic } from "../../../lib/haptics";
import { MOBILE_TAB_BAR_SPACE } from "../../MobileTabBar";

type ListItem = { kind: "header"; key: SectionKey; count: number } | { kind: "row"; key: SectionKey; row: SectionRow };

const SECTION_LABEL_KEY: Record<SectionKey, string> = {
  recent: "mobile.friends.chats",
  friends: "mobile.friends.all_friends",
};

interface MessengerHomeProps {
  incomingRequests: number;
}

export function MessengerHome({ incomingRequests }: MessengerHomeProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [creating, setCreating] = useState(false);
  const hasGroups = useChatCapabilities()?.groups;
  const openView = useFriendsStore((s) => s.openView);
  const friends = useFriendsStore((s) => s.friends);
  const isLoading = useFriendsStore((s) => s.isLoading);
  const me = useFriendsStore((s) => s.currentUser?.uuid);
  const chats = useChatStore((s) => s.chats);
  const readUpTo = useChatStore((s) => s.readUpTo);

  const sections = useMemo(
    () => buildPeopleSections({ friends, chats, readUpTo, me, query, recentLimit: Number.POSITIVE_INFINITY }),
    [friends, chats, readUpTo, me, query],
  );

  const items = useMemo<ListItem[]>(
    () =>
      sections.flatMap((section) =>
        section.rows.length === 0
          ? []
          : [
              { kind: "header" as const, key: section.key, count: section.rows.length },
              ...section.rows.map((row) => ({ kind: "row" as const, key: section.key, row })),
            ],
      ),
    [sections],
  );

  const onlineFriends = useMemo(
    () => friends.filter((f) => isOnlineState(f.state)).sort((a, b) => a.username.localeCompare(b.username)),
    [friends],
  );

  return (
    <div
      ref={setScroller}
      className="fw-scroll h-full overflow-y-auto overflow-x-hidden overscroll-contain"
      style={{ paddingBottom: MOBILE_TAB_BAR_SPACE }}
    >
      <header className="flex items-center gap-2 px-4 pb-2 pt-3">
        <h1 className="fw-title min-w-0 flex-1 truncate text-3xl">{t("mobile.friends.title")}</h1>
        {hasGroups && (
          <button type="button" className="fw-icon-btn h-10 w-10" onClick={() => setCreating(true)} aria-label={t("groups.new")}>
            <Icon icon="solar:users-group-rounded-bold" className="h-6 w-6" />
          </button>
        )}
        <button
          type="button"
          className="fw-icon-btn relative h-10 w-10"
          onClick={() => openView("requests")}
          aria-label={t("friends.view_requests")}
        >
          <Icon icon="solar:user-plus-bold" className="h-6 w-6" />
          <CountBadge count={incomingRequests} corner />
        </button>
      </header>

      <div className="px-4 pb-3">
        <label className="fw-field flex items-center gap-2 px-3 py-2.5">
          <Icon icon="solar:magnifer-linear" className="fw-faint h-5 w-5 shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("friends.search_placeholder")}
            className="fw-name fw-ink min-w-0 flex-1 bg-transparent text-base outline-none"
            enterKeyHint="search"
          />
          {query && (
            <button type="button" className="fw-faint" onClick={() => setQuery("")} aria-label={t("common.clear")}>
              <Icon icon="solar:close-circle-bold" className="h-5 w-5" />
            </button>
          )}
        </label>
      </div>

      {!query && onlineFriends.length > 0 && <OnlineStrip friends={onlineFriends} />}

      {isLoading && friends.length === 0 ? (
        <p className="fw-meta fw-faint px-4 py-8 text-center">{t("common.loading")}</p>
      ) : items.length === 0 ? (
        <p className="fw-meta fw-faint px-4 py-8 text-center">
          {query ? t("friends.no_search_results", { query: query.trim() }) : t("friends.no_friends_hint")}
        </p>
      ) : (
        scroller && (
          <Virtuoso
            customScrollParent={scroller}
            data={items}
            computeItemKey={(_, item) => (item.kind === "header" ? `h:${item.key}` : `${item.key}:${rowKey(item.row)}`)}
            itemContent={(_, item) =>
              item.kind === "header" ? (
                <ListSectionTitle label={t(SECTION_LABEL_KEY[item.key])} count={item.count} />
              ) : (
                <ConversationRow friend={item.row.friend} chat={item.row.chat} unread={item.row.unread} me={me} />
              )
            }
          />
        )
      )}
      {creating && <FriendPickerModal onClose={() => setCreating(false)} />}
    </div>
  );
}

function OnlineStrip({ friends }: { friends: FriendsFriendUser[] }) {
  const { t } = useTranslation();
  const openChat = useFriendsStore((s) => s.openChat);

  return (
    <section className="pb-2">
      <ListSectionTitle label={t("friends.online")} count={friends.length} />
      <div className="no-scrollbar flex gap-3 overflow-x-auto px-4 pb-2">
        {friends.map((friend) => (
          <button
            key={friend.uuid}
            type="button"
            className="flex w-16 shrink-0 flex-col items-center gap-1.5 bg-transparent"
            onClick={() => {
              tapHaptic();
              openChat(friend);
            }}
          >
            <PlayerAvatar uuid={friend.uuid} name={friend.username} size={52} status={friend.state} />
            <span className="fw-meta fw-muted w-full truncate text-center">{friend.username}</span>
          </button>
        ))}
      </div>
    </section>
  );
}


const ConversationRow = memo(function ConversationRow({
  friend,
  chat,
  unread,
  me,
}: {
  friend: FriendsFriendUser | null;
  chat?: ComputedChat;
  unread: number;
  me: string | undefined;
}) {
  const { t } = useTranslation();
  const { openChat, openGroup } = useFriendsStore.getState();
  const online = !!friend && isOnlineState(friend.state);
  const latest = chat?.lastMessage;

  const preview = latest
    ? latest.deleted
      ? t("chat.message_deleted")
      : `${lastSender(chat, me, t)} ${lastMessageText(latest, t)}`.trim()
    : !friend
      ? t("groups.members", { count: chat?.members.length ?? 0 })
      : online && friend.server
      ? t("friends.playing_on", { server: friend.server })
      : presenceText(friend, t);

  return (
    <button
      type="button"
      className="flex w-full items-center gap-3 bg-transparent px-4 py-2.5 text-left active:bg-white/5"
      onClick={() => (friend ? openChat(friend) : chat && openGroup(chat.id))}
    >
      {friend ? (
        <PlayerAvatar uuid={friend.uuid} name={friend.username} size={48} status={friend.state} dim={!online && !latest} />
      ) : (
        chat && <GroupAvatar chat={chat} size={48} />
      )}
      <span className="fw-sep flex min-w-0 flex-1 flex-col gap-0.5 self-stretch justify-center pb-2.5">
        <span className="flex items-baseline gap-2">
          <span className={`fw-name-lg min-w-0 flex-1 truncate ${unread > 0 || online ? "fw-ink" : "fw-muted"}`}>
            {friend?.username ?? chat?.name}
          </span>
          <CallIndicator partner={friend?.uuid ?? chat?.id ?? ""} />
          {latest && <span className="fw-meta fw-faint fw-num shrink-0">{formatListStamp(messageTime(latest), t)}</span>}
        </span>
        <span className="flex items-center gap-2">
          <span className={`fw-meta min-w-0 flex-1 truncate ${unread > 0 ? "fw-ink" : "fw-faint"}`}>{preview}</span>
          <CountBadge count={unread} />
        </span>
      </span>
    </button>
  );
});

function ListSectionTitle({ label, count }: { label: string; count?: number }) {
  return (
    <div className="flex items-baseline gap-2 px-4 pb-1.5 pt-4">
      <span className="fw-label">{label}</span>
      {count !== undefined && <span className="fw-meta fw-faint fw-num">{count}</span>}
    </div>
  );
}
