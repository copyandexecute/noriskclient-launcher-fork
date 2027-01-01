import type { ComputedChat } from "../../../../store/chat-store";
import { memberName } from "../../../../store/chat-store";
import { useFriendsStore } from "../../../../store/friends-store";
import { sameUuid } from "../../../../lib/uuid";
import { PlayerAvatar } from "../PlayerAvatar";

const HEADS = 2;
const HEAD_SHARE = 0.68;

export function GroupAvatar({ chat, size }: { chat: ComputedChat; size: number }) {
  const me = useFriendsStore((s) => s.currentUser?.uuid);
  const heads = chat.members.filter((member) => !sameUuid(member, me)).slice(0, HEADS);
  return (
    <span className="fw-group-avatar" data-alone={heads.length < HEADS} style={{ width: size, height: size }}>
      {heads.map((member) => (
        <PlayerAvatar key={member} uuid={member} name={memberName(chat, member)} size={Math.round(size * HEAD_SHARE)} />
      ))}
    </span>
  );
}
