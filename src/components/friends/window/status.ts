import type { TFunction } from "i18next";
import { placeOf } from "../../../lib/friend-presence";
import type { OnlineState } from "../../../store/friends-store";

interface StatusMeta {
  color: string;
  labelKey: string;
}

const STATUS: Record<OnlineState, StatusMeta> = {
  ONLINE: { color: "var(--fw-online)", labelKey: "friends.status.online" },
  AFK: { color: "var(--fw-away)", labelKey: "friends.status.away" },
  BUSY: { color: "var(--fw-busy)", labelKey: "friends.status.busy" },
  OFFLINE: { color: "var(--fw-offline)", labelKey: "friends.status.offline" },
  INVISIBLE: { color: "var(--fw-offline)", labelKey: "friends.status.invisible" },
};

export const SELECTABLE_STATUSES: OnlineState[] = ["ONLINE", "AFK", "BUSY", "INVISIBLE"];

export function isOnlineState(state: OnlineState | undefined): boolean {
  return state === "ONLINE" || state === "AFK" || state === "BUSY";
}

export function statusMeta(state: OnlineState, self = false): StatusMeta {
  if (state === "INVISIBLE" && !self) return STATUS.OFFLINE;
  return STATUS[state] ?? STATUS.OFFLINE;
}

export function presenceText(friend: { state: OnlineState; clients?: string[] }, t: TFunction): string {
  const status = t(statusMeta(friend.state).labelKey);
  const place = isOnlineState(friend.state) ? placeOf(friend.clients) : null;
  return place ? `${status} · ${t(`friends.place.${place}`)}` : status;
}
