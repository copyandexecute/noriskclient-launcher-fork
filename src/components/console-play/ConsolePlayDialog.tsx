import { useState, type FormEvent } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { useAsyncResource } from "../../hooks/useAsyncResource";
import { useConsolePlay } from "../../hooks/useConsolePlay";
import { sameUuid } from "../../lib/uuid";
import { cn } from "../../lib/utils";
import {
  getConsolePlayWorlds,
  startConsolePlay,
  stopConsolePlay,
  type ConsolePlay,
  type ConsolePlayStatus,
  type FriendWorld,
} from "../../services/console-play-service";
import { useFriendsStore } from "../../store/friends-store";
import { useMinecraftAuthStore } from "../../store/minecraft-auth-store";
import { translateApiError } from "../../utils/nrc-error-translations";
import { PlayerHead } from "../common/PlayerHead";
import { Button } from "../ui/buttons/Button";
import { SearchStyleInput } from "../ui/Input";
import { Modal } from "../ui/Modal";
import { PLAIN_TEXT } from "../ui/typography";

const STATUS_LOOK: Record<ConsolePlayStatus, { icon: string; color: string }> = {
  waiting: { icon: "svg-spinners:ring-resize", color: "text-white/70" },
  found: { icon: "solar:gamepad-bold", color: "text-sky-300" },
  joining: { icon: "svg-spinners:ring-resize", color: "text-sky-300" },
  sent_on: { icon: "solar:check-circle-bold", color: "text-green-400" },
  failed: { icon: "solar:danger-triangle-bold", color: "text-red-400" },
};

const STEPS = ["network", "lan", "join"];
const NO_WORLDS: FriendWorld[] = [];

interface ConsolePlayDialogProps {
  onClose: () => void;
}

export function ConsolePlayDialog({ onClose }: ConsolePlayDialogProps) {
  const { t } = useTranslation();
  const running = useConsolePlay();

  return (
    <Modal title={t("console_play.title")} titleIcon={<Icon icon="solar:gamepad-bold" className="h-6 w-6" />} onClose={onClose}>
      <div className={cn("flex flex-col gap-5 p-6 text-lg leading-snug text-white/80", PLAIN_TEXT)}>
        <p>{t("console_play.intro")}</p>
        {running ? <RunningWorld running={running} /> : <WorldChoice />}
      </div>
    </Modal>
  );
}

function RunningWorld({ running }: { running: ConsolePlay }) {
  const { t } = useTranslation();
  const { icon, color } = STATUS_LOOK[running.status];

  return (
    <>
      <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-black/40 p-4">
        <Icon icon={icon} className={cn("h-6 w-6 shrink-0", color)} />
        <div className="min-w-0 flex-1" role="status">
          <p className={color}>{t(`console_play.status.${running.status}`)}</p>
          <p className="truncate text-base text-white/50">{running.address}</p>
        </div>
        <Button size="xs" variant="flat-secondary" onClick={() => void stopConsolePlay()}>
          {t("console_play.stop")}
        </Button>
      </div>
      <ol className="flex list-inside list-decimal flex-col gap-2">
        {STEPS.map((step) => (
          <li key={step}>{t(`console_play.step.${step}`)}</li>
        ))}
      </ol>
      <p className="text-base text-white/50">{t("console_play.hint")}</p>
    </>
  );
}

function WorldChoice() {
  const { t } = useTranslation();
  const accountId = useMinecraftAuthStore((state) => state.activeAccount?.id);
  const friends = useFriendsStore((state) => state.friends);
  const worlds = useAsyncResource(accountId ? getConsolePlayWorlds : null, [accountId], NO_WORLDS);
  const [address, setAddress] = useState("");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string>();

  const start = async (world: string) => {
    setStarting(true);
    setError(undefined);
    try {
      await startConsolePlay(world);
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
    <>
      {worlds.error && <p className="text-base text-red-400">{t("console_play.friends_error")}</p>}
      {worlds.data.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-white">{t("console_play.friends")}</p>
          <div className="flex max-h-52 flex-col gap-2 overflow-y-auto custom-scrollbar">
            {worlds.data.map((world) => {
              const name = friends.find((friend) => sameUuid(friend.uuid, world.owner))?.username;
              return (
                <button
                  key={world.owner}
                  type="button"
                  disabled={starting}
                  onClick={() => void start(world.address)}
                  className="flex items-center gap-3 rounded-lg border border-white/10 bg-black/40 px-4 py-2 text-left transition-colors hover:border-white/30 disabled:opacity-50"
                >
                  <PlayerHead uuid={world.owner} username={name} size={32} />
                  <span className="min-w-0 flex-1">
                    {name && <span className="block truncate text-white">{name}</span>}
                    <span className="block truncate text-base text-white/50">{world.address}</span>
                  </span>
                  <Icon icon="solar:play-bold" className="h-5 w-5 shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      )}
      <form onSubmit={submit} className="flex flex-col gap-2">
        <label htmlFor="console-play-address" className="text-white">
          {t("console_play.address")}
        </label>
        <div className="flex items-stretch gap-2">
          <SearchStyleInput
            id="console-play-address"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="abcde.alpha.norisk.space"
            disabled={starting}
          />
          <Button
            type="submit"
            variant="flat"
            heightClassName="h-auto"
            disabled={starting || !address.trim()}
            icon={<Icon icon={starting ? "svg-spinners:ring-resize" : "solar:play-bold"} className="h-4 w-4" />}
          >
            {t("console_play.start")}
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-base text-red-400">
            {error}
          </p>
        )}
      </form>
    </>
  );
}
