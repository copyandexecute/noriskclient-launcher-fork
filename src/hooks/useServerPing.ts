import { useEffect, useState } from "react";

import { pingMinecraftServer } from "../services/world-service";
import type { ServerPingState } from "../components/profiles/v3/shared/McServerRow";

const PING_DELAY_MS = 500;

export function useServerPing(address: string): ServerPingState {
  const [ping, setPing] = useState<ServerPingState>(undefined);

  useEffect(() => {
    if (!address) {
      setPing(undefined);
      return;
    }
    let current = true;
    setPing("pending");
    const timer = window.setTimeout(() => {
      pingMinecraftServer(address)
        .then((info) => current && setPing(info))
        .catch(() => current && setPing("error"));
    }, PING_DELAY_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [address]);

  return ping;
}
