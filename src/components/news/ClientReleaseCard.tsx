import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchLatestClientRelease } from "../../services/nrc-service";
import { trackEvent } from "../../services/analytics-service";
import { useThemeStore } from "../../store/useThemeStore";
import { useGlobalModal } from "../../hooks/useGlobalModal";
import type { ClientRelease } from "../../types/clientRelease";
import type { NewsLocale } from "../../types/launcherNews";
import { logError } from "../../utils/logging-utils";
import { readStored, writeStored } from "../../utils/local-storage";
import { NewsCard } from "../ui/NewsCard";
import { ClientReleaseModal } from "./ClientReleaseModal";

const SEEN_KEY = "nrc.clientRelease.seen";
const MODAL_ID = "client-release";

export function useLatestClientRelease(locale: NewsLocale): ClientRelease | null {
  const [release, setRelease] = useState<ClientRelease | null>(null);

  useEffect(() => {
    let current = true;
    fetchLatestClientRelease(locale)
      .then((latest) => current && setRelease(latest))
      .catch((err) => logError(`[ClientRelease] Failed to load the newest release: ${err}`));
    return () => {
      current = false;
    };
  }, [locale]);

  return release;
}

export function ClientReleaseCard({ release, locale }: { release: ClientRelease; locale: NewsLocale }) {
  const { t } = useTranslation();
  const accent = useThemeStore((state) => state.accentColor.value);
  const { showModal, hideModal } = useGlobalModal();
  const [seenVersion, setSeenVersion] = useState(() => readStored(SEEN_KEY, (raw) => raw, null));

  const open = () => {
    setSeenVersion(release.version);
    writeStored(SEEN_KEY, release.version);
    void trackEvent("client_release_opened");
    showModal(
      MODAL_ID,
      <ClientReleaseModal release={release} locale={locale} onClose={() => hideModal(MODAL_ID)} />,
    );
  };

  return (
    <NewsCard
      title={t("client_release.title")}
      imageUrl={release.cover ?? ""}
      accent={accent}
      badge={seenVersion === release.version ? undefined : t("client_release.new")}
      onOpen={open}
    />
  );
}
