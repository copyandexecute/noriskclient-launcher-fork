import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { isMobile } from "../lib/platform";
import { getAutostartEnabled, setAutostartEnabled } from "../services/startup-service";
import { translateApiError } from "../utils/nrc-error-translations";

export function useAutostart() {
  const { t } = useTranslation();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isMobile) return;
    getAutostartEnabled()
      .then(setEnabled)
      .catch((error) => console.error("[useAutostart] Failed to read the autostart entry:", error));
  }, []);

  const change = async (next: boolean) => {
    setSaving(true);
    try {
      await setAutostartEnabled(next);
      setEnabled(next);
    } catch (error) {
      toast.error(t("settings.autostart.failed", { error: translateApiError(error) }));
    } finally {
      setSaving(false);
    }
  };

  return { enabled, saving, change };
}
