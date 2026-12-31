import { useEffect, useState, type ReactNode } from "react";
import { useFriendsStore, type FriendsView } from "../../../store/friends-store";
import { ChatView } from "../../../components/friends/window/chat/ChatView";
import { RequestsView } from "../../../components/friends/window/RequestsView";
import { useOpenConversation, type Conversation } from "../../../components/friends/window/conversation";
import { useFriendRequests } from "../../../components/friends/window/FriendsPanel";
import { MobileStack } from "../../MobileStack";

interface Shown {
  view: Exclude<FriendsView, null>;
  conversation: Conversation | null;
}

export function FriendsStack({ home }: { home: ReactNode }) {
  const activeView = useFriendsStore((s) => s.activeView);
  const conversation = useOpenConversation();
  const openView = useFriendsStore((s) => s.openView);
  const { incoming, outgoing } = useFriendRequests();
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => {
    if (activeView) setShown({ view: activeView, conversation });
  }, [activeView, conversation?.friend, conversation?.group]);

  return (
    <MobileStack open={!!activeView} base={home} onClose={() => openView(null)} topStyle={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      {shown?.view === "chat" && shown.conversation ? (
        <ChatView key={shown.conversation.key} conversation={shown.conversation} />
      ) : shown?.view === "requests" ? (
        <RequestsView incoming={incoming} outgoing={outgoing} />
      ) : null}
    </MobileStack>
  );
}
