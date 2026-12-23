import { useEffect } from "react";
import { sharedPacksEnabled } from "../services/feature-flags-service";
import { useFeatureFlagsStore } from "../store/feature-flags-store";
import { useSharedPacksStore } from "../store/shared-packs-store";

const SYNC_EVERY_MS = 60_000;

export const useSharedPacksEnabled = () => useFeatureFlagsStore((state) => sharedPacksEnabled(state.flags));

export function useSharedPackSync(accountId: string | null | undefined) {
  const enabled = useSharedPacksEnabled();

  useEffect(() => {
    if (!enabled || !accountId) return;
    const { sync, clear } = useSharedPacksStore.getState();
    void sync();
    const timer = setInterval(() => void sync(), SYNC_EVERY_MS);
    return () => {
      clearInterval(timer);
      clear();
    };
  }, [enabled, accountId]);
}
