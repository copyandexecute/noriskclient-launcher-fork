import { type ComponentType, lazy, Suspense, useCallback, useEffect, useState } from "react";
import { cn } from "../../../lib/utils";
import { setDiscordState } from "../../../utils/discordRpc";
import type { HideoutListing } from "../protocol";
import { HideoutBrowser } from "./HideoutBrowser";

interface GameProps {
  hideout: string | null;
  onLeave(): void;
  onReady(): void;
}

type GameModule = { HideoutGame: ComponentType<GameProps> };

const LONGEST_WAIT_MS = 12000;
const FADE_MS = 450;

const [loadGame] = Object.values(import.meta.glob<GameModule>("../game/HideoutGame.tsx"));
const HideoutGame = loadGame && lazy(async () => ({ default: (await loadGame()).HideoutGame }));

type Handover = "browsing" | "entering" | "fading" | "playing";

export function HideoutsPage({ onBack }: { onBack?(): void }) {
  const [visiting, setVisiting] = useState<HideoutListing | null>(null);
  const [handover, setHandover] = useState<Handover>("browsing");

  useEffect(() => {
    setDiscordState("Browsing Hideouts");
  }, []);

  useEffect(() => {
    if (handover === "entering") {
      const timer = window.setTimeout(() => setHandover("fading"), LONGEST_WAIT_MS);
      return () => window.clearTimeout(timer);
    }
    if (handover === "fading") {
      const timer = window.setTimeout(() => setHandover("playing"), FADE_MS);
      return () => window.clearTimeout(timer);
    }
  }, [handover]);

  const enter = useCallback((listing: HideoutListing) => {
    setVisiting(listing);
    setHandover("entering");
  }, []);
  const ready = useCallback(() => setHandover((now) => (now === "entering" ? "fading" : now)), []);
  const leave = useCallback(() => {
    setVisiting(null);
    setHandover("browsing");
  }, []);

  return (
    <div className="relative h-full overflow-hidden">
      {visiting && HideoutGame && (
        <Suspense fallback={null}>
          <HideoutGame hideout={visiting.id} onLeave={leave} onReady={ready} />
        </Suspense>
      )}
      {handover !== "playing" && (
        <div
          className={cn("absolute inset-0 transition-opacity", handover === "fading" && "opacity-0", handover !== "browsing" && "pointer-events-none")}
          style={{ transitionDuration: `${FADE_MS}ms` }}
        >
          <HideoutBrowser onBack={onBack} onEnter={HideoutGame && enter} />
        </div>
      )}
    </div>
  );
}
