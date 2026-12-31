import { PLAY_RIG_OUTLINE, PlayerRig } from "../../components/launcher/PlayerRig";
import { accountDisplayName } from "../../lib/account";
import { PlayRetroGrid } from "../../components/effects/PlayRetroGrid";
import { useHideoutsAvailable } from "../../features/hideout/browser/useHideoutsAvailable";
import { useMinecraftAuthStore } from "../../store/minecraft-auth-store";
import { HideoutsButton } from "./HideoutsButton";

interface HomeScreenProps {
  covered: boolean;
  onOpenHideouts: () => void;
}

export function HomeScreen({ covered, onOpenHideouts }: HomeScreenProps) {
  const hideoutsAvailable = useHideoutsAvailable();
  const account = useMinecraftAuthStore((s) => s.activeAccount);

  return (
    <div className="relative flex h-full items-center justify-center px-4 pt-[env(safe-area-inset-top)]">
      {!covered && <PlayRetroGrid className="pointer-events-none absolute inset-0" />}
      <div className="relative flex w-full max-w-[500px] flex-col items-center">
        <PlayerRig playerName={account ? accountDisplayName(account) : undefined} outline={PLAY_RIG_OUTLINE} paused={covered} />
      </div>
      {hideoutsAvailable && <HideoutsButton onOpen={onOpenHideouts} />}
    </div>
  );
}
