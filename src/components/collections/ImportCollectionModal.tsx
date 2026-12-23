import { useMemo, useState } from "react";
import { Icon } from "@iconify/react";
import { toast } from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { parseLinkList } from "../../lib/collections";
import { loadItems } from "../../services/collections-service";
import { useCollectionsStore } from "../../store/collections-store";
import { parseErrorMessage } from "../../utils/error-utils";
import { Modal } from "../ui/Modal";
import { SearchStyleTextArea } from "../ui/Input";
import { Button } from "../ui/buttons/Button";

const MAX_IMPORT = 500;
const MAX_NAME_LENGTH = 60;

interface ImportCollectionModalProps {
  onClose: () => void;
  onImported: (id: string) => void;
}

export function ImportCollectionModal({ onClose, onImported }: ImportCollectionModalProps) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const list = useMemo(() => parseLinkList(text), [text]);
  const refs = list.refs.slice(0, MAX_IMPORT);

  const importList = async () => {
    setLoading(true);
    try {
      const items = [...(await loadItems(refs)).values()];
      const name = (list.name || t("collections.imported_name")).slice(0, MAX_NAME_LENGTH);
      const id = useCollectionsStore.getState().createCollection(name, items);
      toast.success(t("collections.imported", { found: items.length, total: refs.length }));
      onImported(id);
    } catch (error) {
      toast.error(t("collections.load_failed", { error: parseErrorMessage(error) }));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      title={t("collections.import")}
      titleIcon={<Icon icon="solar:import-bold" className="w-6 h-6" />}
      onClose={onClose}
      width="md"
      footer={
        <div className="flex justify-end">
          <Button size="sm" onClick={importList} disabled={loading || refs.length === 0}>
            {`${t("collections.import")} (${refs.length})`}
          </Button>
        </div>
      }
    >
      <div className="px-6 pt-4 space-y-3">
        <p className="font-minecraft text-sm text-white/70">{t("collections.import_hint")}</p>
        <SearchStyleTextArea
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="https://modrinth.com/mod/sodium"
          icon="solar:link-bold"
          minHeight="180px"
        />
      </div>
    </Modal>
  );
}
