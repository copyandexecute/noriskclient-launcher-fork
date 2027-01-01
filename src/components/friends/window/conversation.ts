import { useFriendsStore, type FriendsFriendUser } from "../../../store/friends-store";
import { findGroup, useChatStore, type ComputedChat } from "../../../store/chat-store";

export type Conversation =
  | { key: string; friend: FriendsFriendUser; group: null }
  | { key: string; friend: null; group: ComputedChat };

export const friendConversation = (friend: FriendsFriendUser): Conversation => ({ key: friend.uuid, friend, group: null });

export function useOpenConversation(): Conversation | null {
  const isChat = useFriendsStore((s) => s.activeView === "chat");
  const friend = useFriendsStore((s) => s.activeChatFriend);
  const activeGroup = useFriendsStore((s) => s.activeGroup);
  const group = useChatStore((s) => findGroup(s.chats, activeGroup));
  if (!isChat) return null;
  if (group) return { key: group.id, friend: null, group };
  return friend && friendConversation(friend);
}
