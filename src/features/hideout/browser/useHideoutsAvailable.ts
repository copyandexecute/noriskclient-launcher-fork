import { useEffect } from "react";
import { create } from "zustand";
import { hideoutsEnabled } from "../../../services/feature-flags-service";
import { useFeatureFlagsStore } from "../../../store/feature-flags-store";
import { loadHideouts } from "../connection";

const useServer = create<{ asked: boolean; answers: boolean }>()(() => ({ asked: false, answers: false }));

function askServer(): void {
  if (useServer.getState().asked) return;
  useServer.setState({ asked: true });
  loadHideouts()
    .then(() => useServer.setState({ answers: true }))
    .catch(() => {});
}

export function useHideoutsAvailable(): boolean {
  const enabled = useFeatureFlagsStore((state) => hideoutsEnabled(state.flags));
  const answers = useServer((state) => state.answers);
  useEffect(() => {
    if (!enabled) askServer();
  }, [enabled]);
  return enabled || answers;
}
