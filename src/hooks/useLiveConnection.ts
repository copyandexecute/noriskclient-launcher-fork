import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useFriendsStore, type OnlineState } from "../store/friends-store";
import { memberName, useChatStore } from "../store/chat-store";
import { toast } from "../components/ui/GlobalToaster";
import i18n from "../i18n/i18n";
import { onFeatureFlagsUpdated } from "../services/feature-flags-service";
import { followFriends, listenAll } from "../lib/friend-events";

interface FriendOnlinePayload {
  uuid: string;
  username: string;
  state: OnlineState;
  server?: string;
}

interface ChatMessagePayload {
  chatId: string;
  senderId: string;
  content: string;
}

interface ServerChangedPayload {
  noriskUser: {
    uuid: string;
    ign: string;
  };
  server: string | null;
}

interface FriendRequestPayload {
  friendRequest?: {
    sender: string;
    receiver: string;
  };
  users?: Array<{
    uuid: string;
    ign: string;
  }>;
}

let liveCalls: Promise<unknown> = Promise.resolve();
const inOrder = (command: "connect_live" | "disconnect_live") =>
  (liveCalls = liveCalls.then(() => invoke(command)).catch((e) => console.warn(`[Live] ${command} failed`, e)));

export function useLiveConnection(accountId: string | null | undefined) {
  useEffect(() => {
    if (!accountId) return;
    const { on, stop } = listenAll();
    const stopFollowing = followFriends();

    on("live:connected", () => useFriendsStore.getState().setLiveConnected(true));
    on("live:disconnected", () => useFriendsStore.getState().setLiveConnected(false));
    on<FriendOnlinePayload>(
      "friends:friend_online",
      (event) => {
        const store = useFriendsStore.getState();
        const friend = store.friends.find(f => f.uuid === event.payload.uuid);
        const username = event.payload.username || friend?.username || "Friend";
        toast.player(i18n.t('friends.notifications.online', { username }), event.payload.uuid);
      }
    );

    on<FriendOnlinePayload>(
      "friends:friend_offline",
      (event) => {
        const store = useFriendsStore.getState();
        const friend = store.friends.find(f => f.uuid === event.payload.uuid);
        const username = event.payload.username || friend?.username || "Friend";
        toast.player(i18n.t('friends.notifications.offline', { username }), event.payload.uuid);
      }
    );

    on<ServerChangedPayload>(
      "friends:server_changed",
      (event) => {
        const uuid = event.payload.noriskUser?.uuid;
        const username = event.payload.noriskUser?.ign;
        const server = event.payload.server;

        if (!uuid) return;

        const store = useFriendsStore.getState();
        const friend = store.friends.find(f => f.uuid === uuid);

        if (server) {
          const displayName = username || friend?.username || "Friend";
          toast.player(i18n.t('friends.notifications.playing_on', { name: displayName, server }), uuid);
        }
      }
    );

    on<FriendRequestPayload>(
      "friends:request_received",
      (event) => {
        const store = useFriendsStore.getState();
        store.loadPendingRequests();
        const senderUuid = event.payload.friendRequest?.sender;
        const senderUser = event.payload.users?.find(u => u.uuid === senderUuid);
        if (senderUser && senderUuid !== store.currentUser?.uuid) {
          toast.player(i18n.t('friends.notifications.friend_request', { name: senderUser.ign }), senderUuid);
        }
      }
    );

    on(
      "friends:request_accepted",
      () => {
        const store = useFriendsStore.getState();
        store.loadFriends(true);
        store.loadPendingRequests();
      }
    );

    on<ChatMessagePayload>(
      "chat:message_received",
      async (event) => {
        await useChatStore.getState().loadChats();
        const chat = useChatStore.getState().chats.find((c) => c.id === event.payload.chatId);
        if (!chat) return;

        const store = useFriendsStore.getState();
        const senderId = event.payload.senderId;
        const content = event.payload.content || "New message";

        if (senderId === store.currentUser?.uuid) return;
        const isOpen = chat.isGroup ? store.activeGroup === chat.id : store.activeChatFriend?.uuid === senderId;
        if (isOpen || chat.muted) return;

        const friend = store.friends.find(f => f.uuid === senderId);
        const sender = friend?.username || memberName(chat, senderId) || "Someone";
        const senderName = chat.isGroup ? i18n.t("groups.sender_in", { name: sender, group: chat.name }) : sender;
        const preview = content.slice(0, 50) + (content.length > 50 ? "..." : "");

        toast.player(i18n.t('friends.notifications.chat_preview', { name: senderName, message: preview }), senderId);
      }
    );

    const connectNow = () => void inOrder("connect_live");
    connectNow();
    const stopWatching = useFriendsStore.subscribe((now, before) => {
      if (before.offline && !now.offline) connectNow();
    });
    window.addEventListener("online", connectNow);
    const flagUpdates = onFeatureFlagsUpdated(connectNow);

    return () => {
      window.removeEventListener("online", connectNow);
      void flagUpdates.then((off) => off());
      stopWatching();
      stop();
      stopFollowing();
      void inOrder("disconnect_live");
      useFriendsStore.getState().setLiveConnected(false);
    };
  }, [accountId]);
}
