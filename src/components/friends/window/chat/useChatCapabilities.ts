import { useEffect, useState } from "react";
import { getChatCapabilities, type ChatCapabilities } from "../../../../services/chat-service";
import { onFeatureFlagsUpdated } from "../../../../services/feature-flags-service";

export function useChatCapabilities(): ChatCapabilities | null {
  const [capabilities, setCapabilities] = useState<ChatCapabilities | null>(null);
  useEffect(() => {
    let stopped = false;
    const check = () =>
      void getChatCapabilities()
        .then((current) => !stopped && setCapabilities(current))
        .catch(() => {});
    check();
    const unlisten = onFeatureFlagsUpdated(check);
    return () => {
      stopped = true;
      void unlisten.then((off) => off());
    };
  }, []);
  return capabilities;
}
