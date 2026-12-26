import { useEffect } from "react";
import { CapeBrowser } from '../capes/CapeBrowser';
import { useAccountScope } from "../../hooks/useAccountScope";
import { setDiscordState } from "../../utils/discordRpc";

export function StoreTab() {
  const scope = useAccountScope();
  useEffect(() => { setDiscordState("Browsing Capes"); }, []);

  return (
    <CapeBrowser key={scope} />
  );
}
