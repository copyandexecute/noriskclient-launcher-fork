import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { isMobile } from "../../lib/platform";
import { useFollowedProjectsStore } from "../../store/followed-projects-store";
import type { UnifiedTeamMember } from "../../types/unified";
import { openFollowCreatorModal } from "./FollowCreatorModal";

export function FollowCreatorButton({ member }: { member: UnifiedTeamMember }) {
  const { t } = useTranslation();
  const { id, username, avatar_url } = member;
  const isFollowed = useFollowedProjectsStore((state) => state.creators.some((creator) => creator.id === id));
  if (!id || isMobile) return null;

  const label = isFollowed ? t("follow.edit") : t("follow.title", { title: username });
  return (
    <button
      type="button"
      onClick={() => openFollowCreatorModal({ id, name: username, avatarUrl: avatar_url })}
      title={label}
      aria-label={label}
      className="w-7 h-7 flex items-center justify-center rounded-md text-white/50 hover:text-white hover:bg-white/10 flex-shrink-0 transition-colors"
    >
      <Icon icon={isFollowed ? "solar:bell-bold" : "solar:bell-linear"} className={isFollowed ? "w-4 h-4 text-accent" : "w-4 h-4"} />
    </button>
  );
}
