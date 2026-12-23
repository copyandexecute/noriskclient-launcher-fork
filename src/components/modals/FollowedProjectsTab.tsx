import type { ReactNode } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { CREATOR_NEWS, type GeneralCreatorRule } from "../../lib/followed-creators";
import { followKey, type GeneralFollowRule } from "../../lib/followed-projects";
import { useFollowedProjectsStore } from "../../store/followed-projects-store";
import { openFollowCreatorModal } from "../mods/FollowCreatorModal";
import { openFollowProjectModal } from "../mods/FollowProjectModal";
import { SegmentedControl } from "../ui/SegmentedControl";

const GENERAL_RULES: GeneralFollowRule[] = ["all", "release", "off"];
const GENERAL_CREATOR_RULES: GeneralCreatorRule[] = [...CREATOR_NEWS, "off"];

export function FollowedProjectsTab() {
  const { t } = useTranslation();
  const { projects, creators, generalRule, generalCreatorRule, setGeneralRule, setGeneralCreatorRule } =
    useFollowedProjectsStore();

  if (projects.length + creators.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-white/50 text-center">
        <Icon icon="solar:bell-off-outline" className="w-12 h-12 mb-2" />
        <p className="font-minecraft text-sm">{t("follow.empty")}</p>
      </div>
    );
  }

  return (
    <>
      {creators.length > 0 && (
        <GeneralChoice label={t("follow.creator.general")}>
          <SegmentedControl
            options={GENERAL_CREATOR_RULES.map((rule) => ({ value: rule, label: t(`follow.creator.general.${rule}`) }))}
            value={generalCreatorRule}
            onChange={setGeneralCreatorRule}
            ariaLabel={t("follow.creator.general")}
          />
        </GeneralChoice>
      )}
      {creators.map((creator) => (
        <FollowedRow
          key={creator.id}
          imageUrl={creator.avatarUrl}
          fallbackIcon="solar:user-bold"
          title={creator.name}
          rule={creator.rule === "general" ? t("follow.rule.general") : t(`follow.creator.rule.${creator.rule}`)}
          onClick={() => openFollowCreatorModal(creator)}
        />
      ))}
      {projects.length > 0 && (
        <GeneralChoice label={t("follow.general")}>
          <SegmentedControl
            options={GENERAL_RULES.map((rule) => ({ value: rule, label: t(`follow.general.${rule}`) }))}
            value={generalRule}
            onChange={setGeneralRule}
            ariaLabel={t("follow.general")}
          />
        </GeneralChoice>
      )}
      {projects.map((project) => (
        <FollowedRow
          key={followKey(project)}
          imageUrl={project.iconUrl}
          fallbackIcon="solar:box-bold"
          title={project.title}
          rule={
            project.rule.kind === "gameVersion"
              ? t("follow.waiting_for", { gameVersion: project.rule.gameVersion })
              : t(`follow.rule.${project.rule.kind}`)
          }
          onClick={() => openFollowProjectModal(project)}
        />
      ))}
    </>
  );
}

function GeneralChoice({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
      <span className="font-minecraft text-sm text-white/70">{label}</span>
      {children}
    </div>
  );
}

interface FollowedRowProps {
  imageUrl: string | null;
  fallbackIcon: string;
  title: string;
  rule: string;
  onClick: () => void;
}

function FollowedRow({ imageUrl, fallbackIcon, title, rule, onClick }: FollowedRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center gap-3 p-2 rounded-lg bg-black/20 hover:bg-white/10 text-left font-minecraft transition-colors"
    >
      {imageUrl ? (
        <img src={imageUrl} alt="" className="w-9 h-9 rounded object-cover flex-shrink-0" />
      ) : (
        <Icon icon={fallbackIcon} className="w-9 h-9 text-white/40 flex-shrink-0" />
      )}
      <span className="flex-1 min-w-0">
        <span className="block truncate text-sm text-white">{title}</span>
        <span className="block truncate text-xs text-white/50">{rule}</span>
      </span>
      <Icon icon="solar:settings-bold" className="w-4 h-4 text-white/40 flex-shrink-0" />
    </button>
  );
}
