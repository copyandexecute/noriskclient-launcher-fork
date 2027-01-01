import type { ComputedChat } from "../../../../store/chat-store";
import { AdPanel, FRIENDS_AD_SLOT } from "../../../ads/AdCard";
import { CallSection } from "../../../voice/CallSection";
import { RAIL_WIDTH } from "../rail/FriendsRail";
import { GroupMembers } from "./GroupMembers";

export function GroupRail({ chat }: { chat: ComputedChat }) {
  return (
    <aside className="fw-pane fw-line-l flex shrink-0 flex-col overflow-hidden" style={{ width: RAIL_WIDTH }}>
      <div className="fw-scroll min-h-0 flex-1 space-y-5 px-3 pb-4 pt-4">
        <CallSection partner={chat.id} />
        <GroupMembers chat={chat} />
      </div>
      <AdPanel slot={FRIENDS_AD_SLOT} className="mx-3 mb-3" />
    </aside>
  );
}
