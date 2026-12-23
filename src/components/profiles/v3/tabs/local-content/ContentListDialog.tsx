import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import { Icon } from "@iconify/react";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { Modal } from "../../../../ui/Modal";
import { Button } from "../../../../ui/buttons/Button";
import { SegmentedControl } from "../../../../ui/SegmentedControl";
import { formatContentList, type ContentListEntry, type ContentListFormat } from "../../../../../lib/content-list";

interface ContentListDialogProps {
  entries: ContentListEntry[];
  onClose: () => void;
}

export function ContentListDialog({ entries, onClose }: ContentListDialogProps) {
  const { t } = useTranslation();
  const [format, setFormat] = useState<ContentListFormat>("names");
  const text = formatContentList(entries, format);

  const copy = () =>
    writeText(text)
      .then(() => toast.success(t("friends.copied")))
      .catch(() => toast.error(t("crash_analysis.toast.copy_failed")));

  return (
    <Modal
      title={t("profiles.v3.list.title")}
      titleIcon={<Icon icon="solar:clipboard-text-bold-duotone" className="w-6 h-6" />}
      onClose={onClose}
      width="lg"
      footer={
        <div className="flex justify-end">
          <Button size="sm" onClick={copy} icon={<Icon icon="solar:copy-bold" className="w-4 h-4" />}>
            {t("profiles.v3.fab.copy")}
          </Button>
        </div>
      }
    >
      <div className="p-6 space-y-4">
        <SegmentedControl<ContentListFormat>
          stretch
          value={format}
          onChange={setFormat}
          options={[
            { value: "names", label: t("profiles.v3.list.names") },
            { value: "files", label: t("profiles.v3.list.files") },
            { value: "links", label: t("profiles.v3.list.links") },
            { value: "markdown", label: "Markdown" },
          ]}
        />
        <textarea
          readOnly
          value={text}
          aria-label={t("profiles.v3.list.title")}
          className="w-full h-64 resize-none rounded-lg bg-black/40 border border-white/10 p-3 font-mono text-sm text-white/85 custom-scrollbar focus:outline-none"
        />
      </div>
    </Modal>
  );
}
