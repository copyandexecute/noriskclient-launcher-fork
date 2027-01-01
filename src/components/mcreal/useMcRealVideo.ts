import { useCallback, useEffect, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { getMcRealPostVideo } from "../../services/mcreal-service";

const SETTLE_MS = 250;

export interface McRealVideoState {
  url: string | null;
  running: boolean;
  onPlaying: () => void;
}

async function loadVideo(postId: string): Promise<Blob> {
  const response = await fetch(convertFileSrc(await getMcRealPostVideo(postId)));
  if (!response.ok) throw new Error(`McReal video could not be read: ${response.status}`);
  return response.blob();
}

export function useMcRealVideo(postId: string, enabled: boolean): McRealVideoState {
  const [url, setUrl] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    const timer = window.setTimeout(() => {
      loadVideo(postId)
        .then((video) => {
          if (cancelled) return;
          objectUrl = URL.createObjectURL(video);
          setUrl(objectUrl);
        })
        .catch((error: unknown) => console.warn("[McReal] Video not available, keeping the still:", error));
    }, SETTLE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setUrl(null);
      setRunning(false);
    };
  }, [postId, enabled]);

  const onPlaying = useCallback(() => setRunning(true), []);

  return { url, running, onPlaying };
}
