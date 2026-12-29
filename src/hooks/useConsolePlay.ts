import { useEffect, useState } from "react";
import { CONSOLE_PLAY_EVENT, getConsolePlay, resumeConsolePlay, type ConsolePlay } from "../services/console-play-service";
import { useTauriEvent } from "./useTauriEvent";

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

export function useConsolePlayResume() {
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") resumeConsolePlay().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);
}
