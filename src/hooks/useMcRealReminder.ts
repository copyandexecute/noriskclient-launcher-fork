import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { toast } from "../components/ui/GlobalToaster";
import i18n from "../i18n/i18n";
import { minutesToPost } from "../lib/mcreal-reminder";
import { mcRealReminderEnabled } from "../services/feature-flags-service";
import { getLauncherConfig } from "../services/launcher-config-service";
import { useFeatureFlagsStore } from "../store/feature-flags-store";
import { logError } from "../utils/logging-utils";

const LAST_REMINDED_KEY = "nrc-mcreal-last-reminded";

async function remind(closesAt: unknown) {
  const minutes = minutesToPost(closesAt, Number(localStorage.getItem(LAST_REMINDED_KEY)), Date.now());
  const isAvailable = mcRealReminderEnabled(useFeatureFlagsStore.getState().flags);
  if (minutes === null || !isAvailable || !(await getLauncherConfig()).mcreal_reminder) return;

  localStorage.setItem(LAST_REMINDED_KEY, String(closesAt));
  const title = i18n.t("mcreal.reminder.title");
  const message = i18n.t("mcreal.reminder.message", { minutes });
  toast.success(`${title} ${message}`);
  await invoke("show_desktop_notification", { title, message });
}

export function useMcRealReminder() {
  useEffect(() => {
    const listening = listen("mcreal:time", (event) =>
      remind(event.payload).catch((error) => logError(`[McReal] The reminder failed: ${error}`)),
    );
    return () => void listening.then((unlisten) => unlisten());
  }, []);
}
