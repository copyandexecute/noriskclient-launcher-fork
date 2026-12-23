import { useEffect, useMemo, useState } from "react";
import { Icon } from "@iconify/react";
import { toast } from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { findNews, followKey, newestVersion, type FollowedProject, type FollowRule } from "../../lib/followed-projects";
import { loadFollowedVersions } from "../../services/followed-projects-service";
import { ModrinthService } from "../../services/modrinth-service";
import { useFollowedProjectsStore } from "../../store/followed-projects-store";
import { ABOVE_IMAGE_VIEWER, useGlobalModalStore } from "../../hooks/useGlobalModal";
import { cn } from "../../lib/utils";
import { Modal } from "../ui/Modal";
import { Select } from "../ui/Select";
import { Button } from "../ui/buttons/Button";

const RULE_KINDS: FollowRule["kind"][] = ["general", "all", "release", "gameVersion"];

type FollowTarget = Omit<FollowedProject, "rule" | "knownUntil">;

interface FollowProjectModalProps {
  target: FollowTarget;
  onClose: () => void;
}

function FollowProjectModal({ target, onClose }: FollowProjectModalProps) {
  const { t } = useTranslation();
  const key = followKey(target);
  const current = useFollowedProjectsStore((state) => state.projects.find((project) => followKey(project) === key));
  const { follow, unfollow } = useFollowedProjectsStore.getState();
  const [kind, setKind] = useState<FollowRule["kind"]>(current?.rule.kind ?? "general");
  const [gameVersion, setGameVersion] = useState(current?.rule.kind === "gameVersion" ? current.rule.gameVersion : "");
  const [releases, setReleases] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    ModrinthService.getModrinthTags()
      .then((tags) => {
        const names = tags.game_versions.filter((entry) => entry.version_type === "release").map((entry) => entry.version);
        setReleases(names);
        setGameVersion((chosen) => chosen || names[0] || "");
      })
      .catch((error) => console.warn("[FollowProject] Could not load the Minecraft versions:", error));
  }, []);

  const gameVersionOptions = useMemo(() => {
    const names = gameVersion && !releases.includes(gameVersion) ? [gameVersion, ...releases] : releases;
    return names.map((name) => ({ value: name, label: name }));
  }, [releases, gameVersion]);

  const save = async () => {
    const rule: FollowRule = kind === "gameVersion" ? { kind, gameVersion } : { kind };
    setSaving(true);
    try {
      const versions = await loadFollowedVersions({ ...target, rule });
      const project: FollowedProject = { ...target, rule, knownUntil: new Date().toISOString() };
      if (rule.kind === "gameVersion" && findNews(project, versions, "all")) {
        toast.error(t("follow.already_available", { title: target.title, gameVersion }));
        return;
      }
      follow({ ...project, knownUntil: newestVersion(versions)?.date_published ?? project.knownUntil });
      toast.success(t("follow.saved", { title: target.title }));
      onClose();
    } catch (error) {
      console.error("[FollowProject] Could not load the versions:", error);
      toast.error(t("mod_detail.load_versions_failed"));
    } finally {
      setSaving(false);
    }
  };

  const stopFollowing = () => {
    unfollow(key);
    onClose();
  };

  return (
    <Modal
      title={t("follow.title", { title: target.title })}
      titleIcon={<Icon icon="solar:bell-bold" className="w-6 h-6" />}
      onClose={onClose}
      width="sm"
      footer={
        <div className="flex justify-end gap-3">
          {current && (
            <Button variant="secondary" size="sm" onClick={stopFollowing} disabled={saving}>
              {t("follow.stop")}
            </Button>
          )}
          <Button size="sm" onClick={save} disabled={saving || (kind === "gameVersion" && !gameVersion)}>
            {current ? t("common.save") : t("follow.start")}
          </Button>
        </div>
      }
    >
      <div className="px-6 pt-4 space-y-2 font-minecraft" role="radiogroup" aria-label={t("follow.question")}>
        <p className="text-sm text-white/70 mb-3">{t("follow.question")}</p>
        {RULE_KINDS.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={kind === option}
            onClick={() => setKind(option)}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border text-left text-sm transition-colors",
              kind === option ? "border-accent bg-white/10 text-white" : "border-white/10 bg-black/20 text-white/70 hover:text-white",
            )}
          >
            <Icon icon={kind === option ? "solar:check-circle-bold" : "solar:record-linear"} className="w-5 h-5 flex-shrink-0" />
            {t(`follow.rule.${option}`)}
          </button>
        ))}
        {kind === "gameVersion" && (
          <Select value={gameVersion} onChange={setGameVersion} options={gameVersionOptions} size="sm" variant="secondary" />
        )}
      </div>
    </Modal>
  );
}

export function openFollowProjectModal({ id, source, title, projectType, iconUrl }: FollowTarget): void {
  const { openModal, closeModal } = useGlobalModalStore.getState();
  const target = { id, source, title, projectType, iconUrl };
  const modalId = `follow-${followKey(target)}`;
  openModal(modalId, <FollowProjectModal target={target} onClose={() => closeModal(modalId)} />, ABOVE_IMAGE_VIEWER);
}
