import { useEffect, useRef, useState } from "react";
import { Icon } from "@iconify/react";
import { toast } from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { findCounterpart, otherPlatform } from "../../services/project-counterpart-service";
import { ModPlatform, type UnifiedModSearchResult, type UnifiedProjectDetails } from "../../types/unified";
import { TagBadge } from "../ui/TagBadge";

interface ProjectCounterpartButtonProps {
  project: UnifiedProjectDetails;
  onOpen: (counterpart: UnifiedModSearchResult) => void;
}

export function ProjectCounterpartButton({ project, onOpen }: ProjectCounterpartButtonProps) {
  const { t } = useTranslation();
  const [isSearching, setIsSearching] = useState(false);
  const isShown = useRef(false);
  const platform = otherPlatform(project.source);

  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);

  const handleClick = async () => {
    if (isSearching) return;
    setIsSearching(true);
    try {
      const counterpart = await findCounterpart(project);
      if (!isShown.current) return;
      if (counterpart) {
        onOpen(counterpart);
      } else {
        toast.error(t("mod_detail.counterpart_not_found", { platform }));
      }
    } catch (error) {
      console.error("Failed to look up the project on the other platform:", error);
      if (isShown.current) toast.error(t("mod_detail.counterpart_failed", { platform }));
    } finally {
      setIsSearching(false);
    }
  };

  const platformIcon = platform === ModPlatform.Modrinth ? "simple-icons:modrinth" : "simple-icons:curseforge";

  return (
    <TagBadge size="sm" onClick={handleClick}>
      <Icon icon={isSearching ? "svg-spinners:ring-resize" : platformIcon} className="w-3 h-3 mr-1" />
      {t("mod_detail.show_on_platform", { platform })}
    </TagBadge>
  );
}
