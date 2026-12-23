import type { Toast } from "react-hot-toast";

export type ShownToast = Pick<Toast, "id" | "type" | "message">;

export function collectNewMessages(toasts: ShownToast[], reported: Set<string>): string[] {
  const shownIds = new Set(toasts.map((item) => item.id));
  for (const id of reported) if (!shownIds.has(id)) reported.delete(id);

  const messages: string[] = [];
  for (const { id, type, message } of toasts) {
    if (type === "loading" || typeof message !== "string" || reported.has(id)) continue;
    reported.add(id);
    messages.push(message);
  }
  return messages;
}
