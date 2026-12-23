import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useTranslation } from "react-i18next";

export function NrcPlusExpiry({ accountId }: { accountId: string }) {
  const { t, i18n } = useTranslation();
  const [expiresAt, setExpiresAt] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setExpiresAt(null);
    invoke<number | null>("get_nrc_plus_expiry", { accountId })
      .then((expiry) => {
        if (!cancelled) setExpiresAt(expiry);
      })
      .catch((error) => console.warn("[NrcPlusExpiry] Could not load the NRC+ expiry:", error));
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  if (expiresAt === null) return null;
  const expiry = new Date(expiresAt);
  if (Number.isNaN(expiry.getTime())) return null;

  return (
    <p className="text-xs text-white/50 font-minecraft truncate" title={expiry.toLocaleString(i18n.language)}>
      {t("auth.nrcPlusUntil", { date: expiry.toLocaleDateString(i18n.language) })}
    </p>
  );
}
