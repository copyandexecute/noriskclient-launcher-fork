import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "@iconify/react";
import { websiteUrl } from "../../config/legal";
import { openExternalUrl } from "../../services/tauri-service";
import { useThemeStore } from "../../store/useThemeStore";
import { logError } from "../../utils/logging-utils";

export function IssuesLink() {
  const { t } = useTranslation();
  const language = useThemeStore((state) => state.language);
  const accent = useThemeStore((state) => state.accentColor.value);

  const openIssues = () => {
    openExternalUrl(websiteUrl("/issues", language)).catch((err) =>
      logError(`[IssuesLink] Failed to open the issue page: ${err}`),
    );
  };

  return (
    <button
      type="button"
      onClick={openIssues}
      className="group mb-3 flex w-full shrink-0 items-center gap-2.5 rounded-md border border-white/10 bg-white/5 px-3 py-2.5 text-left outline-none transition-colors duration-200 hover:border-[var(--issues-accent)] hover:bg-white/10 focus-visible:border-[var(--issues-accent)]"
      style={{ "--issues-accent": accent } as CSSProperties}
    >
      <Icon icon="solar:bug-bold" className="h-7 w-7 shrink-0 text-[var(--issues-accent)]" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-smallcaps text-base leading-none text-white">{t("news.issues.title")}</span>
        <span className="font-minecraft text-xs leading-tight text-white/70 group-hover:text-white">
          {t("news.issues.subtitle")}
        </span>
      </span>
      <Icon icon="solar:arrow-right-up-linear" className="h-4 w-4 shrink-0 text-white/50 group-hover:text-white" />
    </button>
  );
}
