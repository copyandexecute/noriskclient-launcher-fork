import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { openSharePage } from "../../../components/share/share-toast";
import { ZoomLightbox } from "../../../components/ui/ZoomLightbox";
import { useAsyncResource } from "../../../hooks/useAsyncResource";
import { sharedScreenshots, type SharedScreenshot } from "../../../lib/shared-screenshots";
import { getOwnShares, type OwnShare } from "../../../services/share-service";
import { MOBILE_TAB_BAR_SPACE } from "../../MobileTabBar";

const NO_SHARES: OwnShare[] = [];

interface SharedScreenshotsPageProps {
  accountId: string;
  onBack: () => void;
}

export function SharedScreenshotsPage({ accountId, onBack }: SharedScreenshotsPageProps) {
  const { t } = useTranslation();
  const [attempt, setAttempt] = useState(0);
  const [opened, setOpened] = useState<SharedScreenshot | null>(null);
  const { data, loading, error } = useAsyncResource(getOwnShares, [accountId, attempt], NO_SHARES, {
    cacheKey: `own-shares:${accountId}`,
  });
  const screenshots = useMemo(() => sharedScreenshots(data), [data]);

  return (
    <div className="flex h-full flex-col pt-[env(safe-area-inset-top)]">
      <header className="flex shrink-0 items-center gap-2 px-3 py-3">
        <button
          type="button"
          onClick={onBack}
          aria-label={t("common.back")}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-white"
        >
          <Icon icon="solar:alt-arrow-left-linear" className="h-5 w-5" />
        </button>
        <h1 className="font-minecraft text-2xl normal-case text-white">{t("mobile.screenshots.title")}</h1>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3" style={{ paddingBottom: MOBILE_TAB_BAR_SPACE }}>
        {screenshots.length > 0 ? (
          <div className="grid grid-cols-2 gap-2">
            {screenshots.map((screenshot) => (
              <ScreenshotTile key={screenshot.slug} screenshot={screenshot} onOpen={() => setOpened(screenshot)} />
            ))}
          </div>
        ) : loading ? (
          <Notice icon="solar:gallery-bold" title={t("common.loading")} />
        ) : error ? (
          <Notice icon="solar:danger-triangle-bold" title={t("mobile.screenshots.failed")}>
            <button type="button" className="themed-radius mt-2 bg-white/10 px-4 py-2.5 text-base text-white active:bg-white/20" onClick={() => setAttempt((n) => n + 1)}>
              {t("common.try_again")}
            </button>
          </Notice>
        ) : (
          <Notice icon="solar:gallery-bold" title={t("mobile.screenshots.empty")}>
            <p>{t("mobile.screenshots.empty_hint")}</p>
          </Notice>
        )}
      </div>

      {opened && <OpenedScreenshot screenshot={opened} onClose={() => setOpened(null)} />}
    </div>
  );
}

function ScreenshotTile({ screenshot, onOpen }: { screenshot: SharedScreenshot; onOpen: () => void }) {
  const { i18n } = useTranslation();
  const day = new Date(screenshot.createdAt).toLocaleDateString(i18n.language, { day: "numeric", month: "short", year: "numeric" });

  return (
    <button type="button" onClick={onOpen} aria-label={screenshot.title ?? day} className="themed-radius relative aspect-video overflow-hidden bg-black/40">
      <img src={screenshot.previewUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2 pb-1 pt-4 text-left font-minecraft text-xs normal-case text-white">
        {day}
      </span>
    </button>
  );
}

function OpenedScreenshot({ screenshot, onClose }: { screenshot: SharedScreenshot; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const src = useFullPicture(screenshot);
  const until = screenshot.expiresAt
    ? t("share.dialog.until", {
        date: new Date(screenshot.expiresAt).toLocaleDateString(i18n.language, { day: "numeric", month: "long", year: "numeric" }),
      })
    : t("share.expiry.permanent");

  const copyLink = () =>
    writeText(screenshot.pageUrl).then(
      () => toast.success(t("socials.toast.link_copied")),
      () => toast.error(t("mobile.screenshots.copy_failed")),
    );

  return (
    <ZoomLightbox
      src={src}
      onClose={onClose}
      footer={
        <div className="flex w-full flex-col items-center gap-3 px-4 text-center font-minecraft normal-case text-white">
          <div className="w-full">
            {screenshot.title && <p className="truncate text-lg">{screenshot.title}</p>}
            <p className="text-sm text-white/60">{until}</p>
          </div>
          <div className="pointer-events-auto flex gap-2">
            <LightboxAction icon="solar:link-bold" label={t("mobile.screenshots.copy_link")} onClick={() => void copyLink()} />
            <LightboxAction icon="solar:square-arrow-right-up-bold" label={t("share.open")} onClick={() => openSharePage(screenshot.pageUrl)} />
          </div>
        </div>
      }
    />
  );
}

function useFullPicture({ url, previewUrl }: SharedScreenshot): string {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const picture = new Image();
    picture.onload = () => setLoaded(true);
    picture.src = url;
    return () => {
      picture.onload = null;
    };
  }, [url]);

  return loaded ? url : previewUrl;
}

function LightboxAction({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="themed-radius flex items-center gap-2 bg-white/10 px-4 py-2.5 backdrop-blur-md active:bg-white/20">
      <Icon icon={icon} className="h-5 w-5" />
      {label}
    </button>
  );
}

function Notice({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center font-minecraft text-sm normal-case text-white/60">
      <Icon icon={icon} className="h-10 w-10 text-white/40" />
      <p className="text-lg text-white">{title}</p>
      {children}
    </div>
  );
}
