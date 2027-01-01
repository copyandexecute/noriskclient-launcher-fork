import { useTranslation } from "react-i18next";
import { useAsyncResource } from "../../../hooks/useAsyncResource";
import { getAppVersion } from "../../../services/launcher-config-service";
import { changelogFile, whatsNew } from "./whats-new";
import { WidgetLoading, WidgetMessage } from "./WidgetParts";

const CHANGELOGS = import.meta.glob<string>("../../../../changelogs/*.md", { query: "?raw", import: "default" });

async function loadWhatsNew() {
  const version = await getAppVersion();
  const load = CHANGELOGS[`../../../../changelogs/${changelogFile(version)}`];
  return load ? whatsNew(await load()) : [];
}

export function WhatsNewWidget() {
  const { t } = useTranslation();
  const { data: entries, loading } = useAsyncResource(loadWhatsNew, [], [], { cacheKey: "whats-new" });
  if (loading) return <WidgetLoading />;
  if (entries.length === 0) return <WidgetMessage icon="solar:star-bold" text={t("rail_widgets.whats_new.empty")} />;
  return (
    <ul className="flex flex-col gap-2 px-1.5 py-1 font-minecraft normal-case">
      {entries.map(({ title, text }) => (
        <li key={title}>
          <div className="text-sm text-white">{title}</div>
          <p className="text-xs leading-snug text-white/60">{text}</p>
        </li>
      ))}
    </ul>
  );
}
