import type { TFunction } from "i18next";
import { sameUuid } from "../../../../lib/uuid";
import { memberName, toLastMessage, type ChatMessage, type ChatReply, type ComputedChat, type LastMessage } from "../../../../store/chat-store";

export function lastMessageText(message: LastMessage, t: TFunction): string {
  if (message.isCall) return t("voice.card.preview");
  if (!message.content && message.imageCount > 0) return t("chat.image_preview", { count: message.imageCount });
  return message.content;
}

export function lastSender(chat: ComputedChat, me: string | undefined, t: TFunction): string {
  if (!chat.lastMessage) return "";
  if (sameUuid(chat.lastMessage.senderId, me)) return t("chat.you_prefix");
  const name = chat.isGroup && memberName(chat, chat.lastMessage.senderId);
  return name ? `${name}:` : "";
}

export function messageSummary(message: ChatMessage, t: TFunction): string {
  return lastMessageText(toLastMessage(message), t) || t("chat.message_without_text");
}

export function quoteText(reply: ChatReply, original: ChatMessage | undefined, t: TFunction): string {
  if (reply.deleted || original?.deleted) return t("chat.message_deleted");
  return original ? messageSummary(original, t) : reply.content || t("chat.message_without_text");
}
