import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "@iconify/react";
import { clientReleaseUrl, isVideo, splitReleaseText } from "../../lib/client-release";
import { cn } from "../../lib/utils";
import { openExternalUrl } from "../../services/tauri-service";
import { useThemeStore } from "../../store/useThemeStore";
import type { ClientRelease, ClientReleaseFeature } from "../../types/clientRelease";
import { logError } from "../../utils/logging-utils";
import { AccentButton } from "../ui/AccentButton";
import { Modal } from "../ui/Modal";

interface ClientReleaseModalProps {
  release: ClientRelease;
  locale: string;
  onClose: () => void;
}

export function ClientReleaseModal({ release, locale, onClose }: ClientReleaseModalProps) {
  const { t } = useTranslation();

  const openChangelog = () => {
    openExternalUrl(clientReleaseUrl(locale, release.version)).catch((err) =>
      logError(`[ClientRelease] Failed to open the changelog: ${err}`),
    );
  };

  return (
    <Modal
      title={t("client_release.title")}
      titleIcon={<Icon icon="solar:star-bold" className="w-6 h-6" />}
      titleSubtitle={<span className="font-minecraft text-xs text-white/50">{release.version}</span>}
      onClose={onClose}
      footer={
        <AccentButton icon="solar:arrow-right-up-bold" onClick={openChangelog}>
          {t("client_release.all_changes")}
        </AccentButton>
      }
    >
      <div className="flex flex-col gap-4 p-6">
        <div className="flex flex-col gap-2">
          <h3 className="font-smallcaps text-xl text-white">{release.title}</h3>
          <p className="font-minecraft text-sm text-white/70">{release.intro}</p>
        </div>
        <ul className="flex flex-col gap-2">
          {release.features.map((feature, index) => (
            <FeatureRow key={feature.id} feature={feature} initiallyOpen={index === 0} />
          ))}
        </ul>
      </div>
    </Modal>
  );
}

function FeatureRow({ feature, initiallyOpen }: { feature: ClientReleaseFeature; initiallyOpen: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const accent = useThemeStore((state) => state.accentColor.value);
  return (
    <li className="rounded-lg border border-white/10 bg-black/20">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left text-white/80 hover:text-white"
      >
        <span className="flex-1 font-smallcaps text-base">{feature.title}</span>
        <Icon
          icon="solar:alt-arrow-down-bold"
          className={cn("h-4 w-4 shrink-0 transition-transform", open && "rotate-180")}
          style={{ color: accent }}
        />
      </button>
      {open && <FeatureDetails feature={feature} />}
    </li>
  );
}

function FeatureDetails({ feature }: { feature: ClientReleaseFeature }) {
  const { paragraphs, bullets } = splitReleaseText(feature.text);
  return (
    <div className="flex flex-col gap-3 px-4 pb-4 font-minecraft text-sm text-white/70">
      {feature.media && <FeatureMedia url={feature.media} title={feature.title} />}
      {paragraphs.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      {bullets.length > 0 && (
        <ul className="list-disc space-y-1 pl-5">
          {bullets.map((bullet) => (
            <li key={bullet}>{bullet}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FeatureMedia({ url, title }: { url: string; title: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  const shared = { src: url, className: "w-full rounded-md bg-black/30", onError: () => setFailed(true) };
  return isVideo(url) ? (
    <video {...shared} autoPlay muted playsInline />
  ) : (
    <img {...shared} alt={title} />
  );
}
