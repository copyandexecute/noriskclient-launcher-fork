import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { followKey, type GeneralFollowRule } from "../../lib/followed-projects";
import { useFollowedProjectsStore } from "../../store/followed-projects-store";
import { openFollowProjectModal } from "../mods/FollowProjectModal";
import { SegmentedControl } from "../ui/SegmentedControl";

const GENERAL_RULES: GeneralFollowRule[] = ["all", "release", "off"];

export function FollowedProjectsTab() {
  const { t } = useTranslation();
  const { projects, generalRule, setGeneralRule } = useFollowedProjectsStore();

  if (projects.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-white/50 text-center">
        <Icon icon="solar:bell-off-outline" className="w-12 h-12 mb-2" />
        <p className="font-minecraft text-sm">{t("follow.empty")}</p>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        <span className="font-minecraft text-sm text-white/70">{t("follow.general")}</span>
        <SegmentedControl
          options={GENERAL_RULES.map((rule) => ({ value: rule, label: t(`follow.general.${rule}`) }))}
          value={generalRule}
          onChange={setGeneralRule}
          ariaLabel={t("follow.general")}
        />
      </div>
      {projects.map((project) => (
        <button
          key={followKey(project)}
          type="button"
          onClick={() => openFollowProjectModal(project)}
          className="w-full flex items-center gap-3 p-2 rounded-lg bg-black/20 hover:bg-white/10 text-left font-minecraft transition-colors"
        >
          {project.iconUrl ? (
            <img src={project.iconUrl} alt="" className="w-9 h-9 rounded object-cover flex-shrink-0" />
          ) : (
            <Icon icon="solar:box-bold" className="w-9 h-9 text-white/40 flex-shrink-0" />
          )}
          <span className="flex-1 min-w-0">
            <span className="block truncate text-sm text-white">{project.title}</span>
            <span className="block truncate text-xs text-white/50">
              {project.rule.kind === "gameVersion"
                ? t("follow.waiting_for", { gameVersion: project.rule.gameVersion })
                : t(`follow.rule.${project.rule.kind}`)}
            </span>
          </span>
          <Icon icon="solar:settings-bold" className="w-4 h-4 text-white/40 flex-shrink-0" />
        </button>
      ))}
    </>
  );
}
