import { forwardRef, memo, useMemo, useState, type MouseEvent } from "react";
import { Virtuoso } from "react-virtuoso";
import { SearchWithFilters } from "../../ui/SearchWithFilters";
import { CardContextMenu, useCardContextMenu } from "../../ui/CardContextMenu";
import type { ContextMenuItem } from "../../ui/SettingsContextMenu";
import { prefetchOnHover } from "./chat/useChatMessages";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { useFriendsStore, type FriendsFriendUser } from "../../../store/friends-store";
import { messageTime, useChatStore, type ComputedChat } from "../../../store/chat-store";
import { PlayerAvatar } from "./PlayerAvatar";
import { useFriendActions } from "./useFriendActions";
import { CountBadge } from "./CountBadge";
import { SelfBar } from "./SelfBar";
import { VoicePanel } from "../../voice/VoicePanel";
import { CallIndicator } from "../../voice/CallIndicator";
import { lastMessageText, lastSender } from "./chat/last-message";
import { useChatCapabilities } from "./chat/useChatCapabilities";
import { FriendPickerModal } from "./groups/FriendPickerModal";
import { GroupAvatar } from "./groups/GroupAvatar";
import { isOnlineState, presenceText } from "./status";
import { formatListStamp } from "./time";
import { buildPeopleSections, rowKey, type PeopleSection, type SectionKey } from "./people-sections";

interface FriendsListPaneProps {
  incomingCount: number;
  className?: string;
}

export const FriendsListPane = forwardRef<HTMLInputElement, FriendsListPaneProps>(function FriendsListPane(
  { incomingCount, className },
  searchRef,
) {
  const { t } = useTranslation();
  const activeView = useFriendsStore((s) => s.activeView);
  const openView = useFriendsStore((s) => s.openView);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const hasGroups = useChatCapabilities()?.groups;
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);

  return (
    <aside className={`fw-pane fw-line-r w-full shrink-0 flex-col md:flex md:w-[300px] ${className ?? ""}`}>
      <div className="p-3">
        <div className="flex items-center gap-1.5">
          <SearchWithFilters
            inputRef={searchRef}
            placeholder={t("friends.search_placeholder")}
            searchValue={query}
            onSearchChange={setQuery}
            showSort={false}
            showFilter={false}
            compact
            className="min-w-0 flex-1"
          />
          {hasGroups && (
            <button
              type="button"
              className="fw-icon-btn"
              onClick={() => setCreating(true)}
              title={t("groups.new")}
              aria-label={t("groups.new")}
            >
              <Icon icon="solar:users-group-rounded-bold" className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            className="fw-icon-btn"
            data-active={activeView === "requests"}
            onClick={() => openView("requests")}
            title={t("friends.requests_title")}
            aria-label={t("friends.requests_title")}
          >
            <Icon icon="solar:inbox-bold" className="h-4 w-4" />
            <CountBadge count={incomingCount} max={9} corner />
          </button>
        </div>
      </div>

      <div ref={setScroller} className="fw-scroll min-h-0 flex-1 px-2 pb-2">
        {scroller && <PeopleList query={query} scroller={scroller} />}
      </div>

      <VoicePanel />
      <SelfBar />
      {creating && <FriendPickerModal onClose={() => setCreating(false)} />}
    </aside>
  );
});

const SECTION_META: Record<SectionKey, { labelKey: string; icon: string }> = {
  recent: { labelKey: "friends.section_recent", icon: "solar:chat-line-bold" },
  friends: { labelKey: "friends.section_friends", icon: "solar:users-group-rounded-bold" },
};

type ListItem =
  | { kind: "header"; section: PeopleSection }
  | { kind: "row"; section: SectionKey; row: PeopleSection["rows"][number] };

function PeopleList({ query, scroller }: { query: string; scroller: HTMLElement }) {
  const { t } = useTranslation();
  const friends = useFriendsStore((s) => s.friends);
  const isLoading = useFriendsStore((s) => s.isLoading);
  const currentUserUuid = useFriendsStore((s) => s.currentUser?.uuid);
  const chats = useChatStore((s) => s.chats);
  const readUpTo = useChatStore((s) => s.readUpTo);
  const [collapsed, setCollapsed] = useState<Partial<Record<SectionKey, boolean>>>({});
  const menu = useFriendMenu();

  const sections = useMemo(
    () => buildPeopleSections({ friends, chats, readUpTo, me: currentUserUuid, query }),
    [friends, chats, readUpTo, currentUserUuid, query],
  );

  const items = useMemo<ListItem[]>(
    () =>
      sections.flatMap((section) =>
        section.rows.length === 0
          ? []
          : [
              { kind: "header" as const, section },
              ...(collapsed[section.key]
                ? []
                : section.rows.map((row) => ({ kind: "row" as const, section: section.key, row }))),
            ],
      ),
    [sections, collapsed],
  );

  if (isLoading) return <ListSkeleton />;

  if (friends.length === 0 && !chats.some((chat) => chat.isGroup)) {
    return (
      <ListEmpty
        icon="solar:users-group-rounded-bold"
        title={t("friends.no_friends_title")}
        body={t("friends.no_friends_hint")}
      />
    );
  }

  if (sections.every((s) => s.rows.length === 0)) {
    return <ListEmpty icon="solar:magnifer-bold" title={t("friends.no_search_results", { query: query.trim() })} />;
  }

  return (
    <>
      <Virtuoso
        customScrollParent={scroller}
        data={items}
        computeItemKey={(_, item) => (item.kind === "header" ? `h:${item.section.key}` : `${item.section}:${rowKey(item.row)}`)}
        itemContent={(_, item) =>
          item.kind === "header" ? (
            <SectionHeader
              section={item.section}
              collapsed={!!collapsed[item.section.key]}
              onToggle={() => setCollapsed((c) => ({ ...c, [item.section.key]: !c[item.section.key] }))}
            />
          ) : item.section === "recent" && item.row.chat ? (
            <div className="pb-px">
              <ChatRow chat={item.row.chat} friend={item.row.friend} unread={item.row.unread} onMenu={menu.open} />
            </div>
          ) : item.row.friend && (
            <div className="pb-px">
              <FriendRow friend={item.row.friend} unread={item.row.unread} onMenu={menu.open} />
            </div>
          )
        }
      />
      {menu.element}
    </>
  );
}

type OpenFriendMenu = (friend: FriendsFriendUser, event: MouseEvent<HTMLElement>) => void;

function useFriendMenu() {
  const { t } = useTranslation();
  const openChat = useFriendsStore((s) => s.openChat);
  const { busy, togglePing, remove, copy, popOut, confirmDialog } = useFriendActions();
  const { menu, open, close } = useCardContextMenu<FriendsFriendUser>();


  const friend = menu?.target;
  const server = friend && isOnlineState(friend.state) ? friend.server : null;
  const items: ContextMenuItem<FriendsFriendUser>[] = friend
    ? [
        { id: "chat", label: t("friends.menu.open_chat"), icon: "solar:chat-line-bold", onClick: openChat },
        {
          id: "popout",
          label: t("friends.menu.pop_out"),
          icon: "solar:square-arrow-right-up-bold",
          onClick: popOut,
        },
        {
          id: "ping",
          label: t(friend.pingEnabled ? "friends.ping_disable" : "friends.ping_enable"),
          icon: friend.pingEnabled ? "solar:bell-linear" : "solar:bell-bing-bold",
          disabled: busy,
          onClick: togglePing,
        },
        ...(server
          ? [{ id: "server", label: t("friends.menu.copy_server"), icon: "solar:server-bold", separator: true, onClick: () => copy(server) }]
          : []),
        { id: "name", label: t("friends.menu.copy_name"), icon: "solar:copy-bold", separator: !server, onClick: (f) => copy(f.username) },
        { id: "uuid", label: t("friends.menu.copy_uuid"), icon: "solar:hashtag-bold", onClick: (f) => copy(f.uuid) },
        {
          id: "remove",
          label: t("friends.remove_friend"),
          icon: "solar:user-minus-bold",
          destructive: true,
          separator: true,
          onClick: remove,
        },
      ]
    : [];

  const element = (
    <>
      <CardContextMenu menu={menu} items={items} onClose={close} />
      {confirmDialog}
    </>
  );

  return { open, element };
}

function SectionHeader({
  section,
  collapsed,
  onToggle,
}: {
  section: PeopleSection;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  return (
    <button type="button" className="fw-group-toggle" onClick={onToggle} aria-expanded={!collapsed}>
      <Icon
        icon="solar:alt-arrow-down-linear"
        className="fw-faint h-3 w-3 transition-transform"
        style={{ transform: collapsed ? "rotate(-90deg)" : undefined }}
      />
      <Icon icon={SECTION_META[section.key].icon} className="fw-faint h-3 w-3" />
      <span className="fw-label">{t(SECTION_META[section.key].labelKey)}</span>
      <span className="fw-label fw-num">{section.rows.length}</span>
      {section.key === "friends" && section.online > 0 && (
        <span className="fw-label fw-num ml-auto flex items-center gap-1.5">
          <span className="fw-dot" style={{ backgroundColor: "var(--fw-online)" }} />
          {t("friends.online_count", { count: section.online })}
        </span>
      )}
    </button>
  );
}

const FriendRow = memo(function FriendRow({
  friend,
  unread,
  onMenu,
}: {
  friend: FriendsFriendUser;
  unread: number;
  onMenu: OpenFriendMenu;
}) {
  const { t } = useTranslation();
  const isActive = useFriendsStore((s) => s.activeView === "chat" && s.activeChatFriend?.uuid === friend.uuid);
  const openChat = useFriendsStore((s) => s.openChat);
  const online = isOnlineState(friend.state);

  return (
    <button
      type="button"
      className="fw-row"
      data-active={isActive}
      {...prefetchOnHover(friend.uuid)}
      onClick={() => openChat(friend)}
      onContextMenu={(e) => onMenu(friend, e)}
    >
      <PlayerAvatar uuid={friend.uuid} name={friend.username} size={32} status={friend.state} dim={!online} />
      <span className="min-w-0 flex-1">
        <span className={`fw-name block truncate ${online ? "fw-ink" : "fw-muted"}`}>{friend.username}</span>
        <span className="fw-meta fw-faint block truncate">
          {online && friend.server
            ? t("friends.playing_on", { server: friend.server })
            : presenceText(friend, t)}
        </span>
      </span>
      <CallIndicator partner={friend.uuid} />
      <CountBadge count={unread} />
    </button>
  );
});

const ChatRow = memo(function ChatRow({
  chat,
  friend,
  unread,
  onMenu,
}: {
  chat: ComputedChat;
  friend: FriendsFriendUser | null;
  unread: number;
  onMenu: OpenFriendMenu;
}) {
  const { t } = useTranslation();
  const isActive = useFriendsStore(
    (s) => s.activeView === "chat" && (friend ? s.activeChatFriend?.uuid === friend.uuid : s.activeGroup === chat.id),
  );
  const { openChat, openGroup } = useFriendsStore.getState();
  const currentUserUuid = useFriendsStore((s) => s.currentUser?.uuid);
  const latest = chat.lastMessage;
  const partner = friend?.uuid ?? chat.id;
  const sender = lastSender(chat, currentUserUuid, t);

  return (
    <button
      type="button"
      className="fw-row"
      data-active={isActive}
      {...prefetchOnHover(partner)}
      onClick={() => (friend ? openChat(friend) : openGroup(chat.id))}
      onContextMenu={friend ? (e) => onMenu(friend, e) : undefined}
    >
      {friend ? (
        <PlayerAvatar uuid={friend.uuid} name={friend.username} size={32} status={friend.state} />
      ) : (
        <GroupAvatar chat={chat} size={32} />
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className={`fw-name min-w-0 flex-1 truncate ${unread > 0 ? "fw-ink" : "fw-muted"}`}>{friend?.username ?? chat.name}</span>
          <span className="fw-meta fw-faint fw-num shrink-0">{formatListStamp(messageTime(latest) || chat.activeAt, t)}</span>
        </span>
        <span className="flex items-center gap-2">
          <span className={`fw-meta block min-w-0 flex-1 truncate ${unread > 0 ? "fw-muted" : "fw-faint"}`}>
            {sender && <span className="fw-faint">{sender} </span>}
            {!latest && t("groups.members", { count: chat.members.length })}
            {latest?.deleted ? (
              <span className="italic">{t("chat.message_deleted")}</span>
            ) : (
              latest && (lastMessageText(latest, t) || t("chat.message_without_text"))
            )}
          </span>
          <CallIndicator partner={partner} />
          <CountBadge count={unread} />
        </span>
      </span>
    </button>
  );
});

function ListSkeleton() {
  return (
    <div className="space-y-1 pt-3">
      {[70, 52, 84, 60, 46].map((w, i) => (
        <div key={i} className="flex items-center gap-2.5 px-2 py-2">
          <span className="fw-skeleton h-8 w-8" />
          <span className="flex-1 space-y-1.5">
            <span className="fw-skeleton block h-2.5" style={{ width: `${w}%` }} />
            <span className="fw-skeleton block h-2 w-1/3" />
          </span>
        </div>
      ))}
    </div>
  );
}

function ListEmpty({ icon, title, body }: { icon: string; title: string; body?: string }) {
  return (
    <div className="flex flex-col items-center px-6 pt-12 text-center">
      <span className="fw-icon-tile mb-3">
        <Icon icon={icon} className="h-6 w-6" />
      </span>
      <p className="fw-name fw-muted">{title}</p>
      {body && <p className="fw-meta fw-faint mt-1">{body}</p>}
    </div>
  );
}
