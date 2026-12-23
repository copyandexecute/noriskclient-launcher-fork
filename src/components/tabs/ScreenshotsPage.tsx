import { useEffect } from "react";

import { MediaSwitch } from "../clips/MediaSwitch";
import { ScreenshotsTabV3 } from "../profiles/v3/tabs/ScreenshotsTabV3";
import { useClipsStore } from "../../store/clips-store";
import { setDiscordState } from "../../utils/discordRpc";

export function ScreenshotsPage() {
  const clipsEnabled = useClipsStore((state) => state.enabled);

  useEffect(() => {
    setDiscordState("Browsing Screenshots");
  }, []);

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <ScreenshotsTabV3 toolbarStart={clipsEnabled && <MediaSwitch active="screenshots" />} />
    </div>
  );
}
