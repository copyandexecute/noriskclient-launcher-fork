import { lazy, Suspense, useState } from "react";
import { useFriendsStore } from "../store/friends-store";
import { useChatStore, visibleUnread } from "../store/chat-store";
import { useMinecraftAuthStore } from "../store/minecraft-auth-store";
import { useFriendsRefresh } from "../components/friends/window/FriendsPanel";
import { SettingsModal } from "../components/modals/SettingsModal";
import { LauncherBackdrop, useLauncherSurface } from "../components/layout/LauncherBackdrop";
import { useLiveConnection } from "../hooks/useLiveConnection";
import { MobileTabBar, type MobileTab } from "./MobileTabBar";
import { HomeScreen } from "./screens/HomeScreen";
import { FriendsScreen } from "./screens/FriendsScreen";
import { MeScreen } from "./screens/MeScreen";
import { McRealScreen } from "./screens/mcreal/McRealScreen";
import { MobileStack } from "./MobileStack";
import { SignInPrompt } from "./SignInPrompt";
import { useBackHandler, useSystemBackButton } from "./useBackHandler";

const HideoutsPage = lazy(async () => ({
  default: (await import("../features/hideout/browser/HideoutsPage")).HideoutsPage,
}));

function useUnreadChatCount(): number {
  const me = useFriendsStore((s) => s.currentUser?.uuid);
  const chats = useChatStore((s) => s.chats);
  const readUpTo = useChatStore((s) => s.readUpTo);
  return chats.reduce((sum, chat) => sum + visibleUnread(chat, me, readUpTo), 0);
}

const backdropTab = (tab: MobileTab) => (tab === "home" ? "play" : tab);

export function MobileApp() {
  const activeAccountId = useMinecraftAuthStore((s) => s.activeAccount?.id);
  const [tab, setTab] = useState<MobileTab>("home");
  useSystemBackButton();
  const { style, shouldShowEffects } = useLauncherSurface(backdropTab(tab));

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden text-white" style={style}>
      <div className="pointer-events-none absolute inset-0">
        <LauncherBackdrop activeTab={backdropTab(tab)} showEffects={shouldShowEffects} />
      </div>
      <SignedInApp key={activeAccountId ?? "signed-out"} tab={tab} setTab={setTab} />
    </div>
  );
}

function SignedInApp({ tab, setTab }: { tab: MobileTab; setTab: (tab: MobileTab) => void }) {
  const accountId = useMinecraftAuthStore((s) => s.activeAccount?.id);
  useLiveConnection(accountId);
  const friendsViewOpen = useFriendsStore((s) => s.activeView !== null);
  const pendingRequests = useFriendsStore((s) => s.pendingRequests.length);
  const unreadChats = useUnreadChatCount();
  const { refreshAll, refreshing } = useFriendsRefresh();
  const [inHideouts, setInHideouts] = useState(false);
  const hideTabBar = (!!accountId && tab === "friends" && friendsViewOpen) || (tab === "home" && inHideouts);
  useBackHandler(tab !== "home", () => setTab("home"));

  return (
    <>
      <main className="relative z-10 min-h-0 flex-1">
        {tab === "home" && (
          <MobileStack
            open={inHideouts}
            base={<HomeScreen covered={inHideouts} onOpenHideouts={() => setInHideouts(true)} />}
            onClose={() => setInHideouts(false)}
          >
            <Suspense fallback={null}>
              <HideoutsPage onBack={() => setInHideouts(false)} />
            </Suspense>
          </MobileStack>
        )}
        {!accountId && (tab === "mcreal" || tab === "friends") && <SignInPrompt />}
        {accountId && tab === "mcreal" && <McRealScreen onOpenChat={() => setTab("friends")} />}
        {accountId && tab === "friends" && (
          <FriendsScreen refreshing={refreshing} onRetry={() => void refreshAll({ manual: true })} />
        )}
        {tab === "me" && <MeScreen onOpenFriends={() => setTab("friends")} />}
      </main>
      <MobileTabBar active={tab} onSelect={setTab} badges={{ friends: accountId ? unreadChats + pendingRequests : 0 }} pushedAway={hideTabBar} />
      <SettingsModal />
    </>
  );
}
