import { useState, type FormEvent } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { useAsyncResource } from "../../hooks/useAsyncResource";
import { cn } from "../../lib/utils";
import { sameUuid } from "../../lib/uuid";
import { getConsolePlayWorlds, type FriendWorld } from "../../services/console-play-service";
import { useFriendsStore } from "../../store/friends-store";
import { useMinecraftAuthStore } from "../../store/minecraft-auth-store";
import { translateApiError } from "../../utils/nrc-error-translations";
import { PlayerHead } from "../common/PlayerHead";
import { Button } from "../ui/buttons/Button";
import { SearchStyleInput } from "../ui/Input";
import { PLAIN_TEXT } from "../ui/typography";

const NO_WORLDS: FriendWorld[] = [];

interface ServerChoiceProps {
  onStart: (address: string) => Promise<void>;
}

export function ServerChoice({ onStart }: ServerChoiceProps) {
  const { t } = useTranslation();
  const accountId = useMinecraftAuthStore((state) => state.activeAccount?.id);
  const friends = useFriendsStore((state) => state.friends);
  const worlds = useAsyncResource(accountId ? getConsolePlayWorlds : null, [accountId], NO_WORLDS);
  const [address, setAddress] = useState("");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string>();

  const start = async (server: string) => {
    setStarting(true);
    setError(undefined);
    try {
      await onStart(server);
    } catch (e) {
      setError(translateApiError(e));
    } finally {
      setStarting(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void start(address);
  };

  return (
    <div className={cn("flex flex-col gap-3 text-lg leading-snug", PLAIN_TEXT)}>
      <form onSubmit={submit} className="flex items-stretch gap-2">
        <div className="min-w-0 flex-1">
          <SearchStyleInput
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder={t("console_play.address")}
            aria-label={t("console_play.address")}
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            disabled={starting}
          />
        </div>
        <Button type="submit" size="xs" variant="flat" className="shrink-0" heightClassName="h-auto" disabled={starting || !address.trim()}>
          {t("console_play.start")}
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-base text-red-400">
          {error}
        </p>
      )}
      {worlds.data.length > 0 && (
        <div className="-mx-2 max-h-60 overflow-y-auto custom-scrollbar">
          {worlds.data.map((world) => {
            const name = friends.find((friend) => sameUuid(friend.uuid, world.owner))?.username;
            return (
              <button
                key={world.owner}
                type="button"
                disabled={starting}
                onClick={() => void start(world.address)}
                className="themed-radius flex w-full items-center gap-3 bg-transparent px-2 py-2 text-left text-white hover:bg-white/5 active:bg-white/10 disabled:opacity-50"
              >
                <PlayerHead uuid={world.owner} username={name} size={32} />
                <span className="min-w-0 flex-1 truncate">{name ?? world.address}</span>
                <Icon icon="solar:play-bold" className="h-4 w-4 shrink-0 text-white/50" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
