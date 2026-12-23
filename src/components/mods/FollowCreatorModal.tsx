import { useState } from "react";
import { Icon } from "@iconify/react";
import { toast } from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { ABOVE_IMAGE_VIEWER, useGlobalModalStore } from "../../hooks/useGlobalModal";
import { CREATOR_NEWS, newestActivity, type CreatorRule, type FollowedCreator } from "../../lib/followed-creators";
import { ModrinthService } from "../../services/modrinth-service";
import { useFollowedProjectsStore } from "../../store/followed-projects-store";
import { Button } from "../ui/buttons/Button";
import { Modal } from "../ui/Modal";
import { FollowRuleChoice } from "./FollowRuleChoice";

type CreatorTarget = Pick<FollowedCreator, "id" | "name" | "avatarUrl">;

interface FollowCreatorModalProps {
  target: CreatorTarget;
  onClose: () => void;
}

function FollowCreatorModal({ target, onClose }: FollowCreatorModalProps) {
  const { t } = useTranslation();
  const current = useFollowedProjectsStore((state) => state.creators.find((creator) => creator.id === target.id));
  const { followCreator, unfollowCreator } = useFollowedProjectsStore.getState();
  const [rule, setRule] = useState<CreatorRule>(current?.rule ?? "general");
  const [saving, setSaving] = useState(false);

  const options = [
    { value: "general" as CreatorRule, label: t("follow.rule.general") },
    ...CREATOR_NEWS.map((news) => ({ value: news as CreatorRule, label: t(`follow.creator.rule.${news}`) })),
  ];

  const save = async () => {
    setSaving(true);
    try {
      const knownUntil =
        current?.knownUntil ??
        newestActivity(await ModrinthService.getUserProjects(target.id)) ??
        new Date().toISOString();
      followCreator({ ...target, rule, knownUntil });
      toast.success(t("follow.saved", { title: target.name }));
      onClose();
    } catch (error) {
      console.error("[FollowCreator] Could not load the projects:", error);
      toast.error(t("follow.creator.failed", { creator: target.name }));
    } finally {
      setSaving(false);
    }
  };

  const stopFollowing = () => {
    unfollowCreator(target.id);
    onClose();
  };

  return (
    <Modal
      title={t("follow.title", { title: target.name })}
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
          <Button size="sm" onClick={save} disabled={saving}>
            {current ? t("common.save") : t("follow.start")}
          </Button>
        </div>
      }
    >
      <div className="px-6 pt-4">
        <FollowRuleChoice<CreatorRule> options={options} value={rule} onChange={setRule} />
      </div>
    </Modal>
  );
}

export function openFollowCreatorModal({ id, name, avatarUrl }: CreatorTarget): void {
  const { openModal, closeModal } = useGlobalModalStore.getState();
  const modalId = `follow-creator-${id}`;
  openModal(modalId, <FollowCreatorModal target={{ id, name, avatarUrl }} onClose={() => closeModal(modalId)} />, ABOVE_IMAGE_VIEWER);
}
