import { useState } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { ABOVE_IMAGE_VIEWER, useGlobalModalStore } from "../../hooks/useGlobalModal";
import { itemKey, type CollectionItem } from "../../lib/collections";
import { useCollectionsStore } from "../../store/collections-store";
import { Modal } from "../ui/Modal";
import { SearchStyleInput } from "../ui/Input";
import { Button } from "../ui/buttons/Button";

interface AddToCollectionModalProps {
  item: CollectionItem;
  onClose: () => void;
}

function AddToCollectionModal({ item, onClose }: AddToCollectionModalProps) {
  const { t } = useTranslation();
  const { collections, createCollection, toggleItem } = useCollectionsStore();
  const [name, setName] = useState("");

  const create = () => {
    if (!name.trim()) return;
    createCollection(name.trim(), [item]);
    setName("");
  };

  return (
    <Modal
      title={t("collections.add_title", { title: item.title })}
      titleIcon={<Icon icon="solar:bookmark-bold" className="w-6 h-6" />}
      onClose={onClose}
      width="sm"
    >
      <div className="p-6 space-y-2 font-minecraft">
        {collections.map((collection) => {
          const included = collection.items.some((saved) => itemKey(saved) === itemKey(item));
          return (
            <button
              key={collection.id}
              type="button"
              role="checkbox"
              aria-checked={included}
              onClick={() => toggleItem(collection.id, item)}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border border-white/10 bg-black/20 hover:bg-white/10 text-left text-sm text-white transition-colors"
            >
              <Icon icon={included ? "solar:check-circle-bold" : "solar:record-linear"} className="w-5 h-5 flex-shrink-0" />
              <span className="flex-1 truncate">{collection.name}</span>
              <span className="text-xs text-white/40">{collection.items.length}</span>
            </button>
          );
        })}
        <form
          className="flex items-center gap-2 pt-2"
          onSubmit={(event) => {
            event.preventDefault();
            create();
          }}
        >
          <div className="flex-1 min-w-0">
            <SearchStyleInput
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("collections.name")}
              icon="solar:folder-bold"
            />
          </div>
          <Button type="submit" size="sm" disabled={!name.trim()}>
            {t("collections.create")}
          </Button>
        </form>
      </div>
    </Modal>
  );
}

export function openAddToCollectionModal(item: CollectionItem): void {
  const { openModal, closeModal } = useGlobalModalStore.getState();
  const modalId = `collection-${itemKey(item)}`;
  openModal(modalId, <AddToCollectionModal item={item} onClose={() => closeModal(modalId)} />, ABOVE_IMAGE_VIEWER);
}
