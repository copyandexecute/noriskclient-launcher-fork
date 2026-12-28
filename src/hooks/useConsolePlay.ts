import { useEffect, useState } from "react";
import {
  CONSOLE_PLAY_EVENT,
  getConsolePlay,
  startConsolePlay,
  type ConsolePlay,
  type ConsolePlayStatus,
} from "../services/console-play-service";
import { useTauriEvent } from "./useTauriEvent";

const LOOKING_FOR_CONSOLE: ConsolePlayStatus[] = ["waiting", "found", "failed"];

export function useConsolePlay() {
  const [current, setCurrent] = useState<ConsolePlay | null>(null);

  useTauriEvent<ConsolePlay | null>(CONSOLE_PLAY_EVENT, setCurrent);

  useEffect(() => {
    let active = true;
    getConsolePlay()
      .then((running) => active && setCurrent((known) => known ?? running))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return current;
}

async function resume() {
  const running = await getConsolePlay();
  if (running && LOOKING_FOR_CONSOLE.includes(running.status)) await startConsolePlay(running.address);
}

export function useConsolePlayResume() {
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") resume().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);
}
