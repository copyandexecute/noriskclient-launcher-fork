import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import type { CollectionItem } from "../../lib/collections";
import { loaderLabel } from "../../lib/loader-icons";
import { ModPlatform } from "../../types/unified";
import { ActionButton } from "../ui/ActionButton";
import { TagBadge } from "../ui/TagBadge";

interface CollectionItemRowProps {
  item: CollectionItem;
  onOpen: () => void;
  onRemove: () => void;
}

export function CollectionItemRow({ item, onOpen, onRemove }: CollectionItemRowProps) {
  const { t } = useTranslation();
  const fromModrinth = item.source === ModPlatform.Modrinth;

  return (
    <div
      onClick={onOpen}
      className="flex items-center gap-4 p-3 rounded-lg bg-black/20 border border-white/10 hover:border-white/20 transition-colors cursor-pointer font-minecraft"
    >
      {item.iconUrl ? (
        <img src={item.iconUrl} alt="" className="w-14 h-14 rounded-md object-cover flex-shrink-0" />
      ) : (
        <Icon icon="solar:box-bold" className="w-14 h-14 text-white/30 flex-shrink-0" />
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2">
          <span className="text-white text-lg truncate">{item.title}</span>
          {item.author && <span className="text-xs text-gray-400 truncate">{t("modrinth.by_author", { author: item.author })}</span>}
        </div>
        <p className="text-xs text-gray-300 truncate mb-1.5">{item.description}</p>
        <div className="flex flex-wrap items-center gap-1">
          <TagBadge variant={fromModrinth ? "success" : "warning"} size="sm">
            {item.source}
          </TagBadge>
          <TagBadge variant="info" size="sm">
            {t(`collections.type.${item.projectType}`)}
          </TagBadge>
          {item.loaders.slice(0, 4).map((loader) => (
            <TagBadge key={loader} size="sm">
              {loaderLabel(loader)}
            </TagBadge>
          ))}
        </div>
      </div>
      <ActionButton
        icon="solar:trash-bin-trash-bold"
        variant="icon-only"
        tooltip={t("collections.remove_item")}
        onClick={(event) => {
          event.stopPropagation();
          onRemove();
        }}
        size="sm"
      />
    </div>
  );
}
