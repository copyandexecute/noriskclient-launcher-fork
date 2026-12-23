import { useState } from "react";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";

import { Modal } from "./Modal";
import { Button } from "./buttons/Button";
import { SearchStyleInput } from "./Input";

interface Props {
  title: string;
  label: string;
  currentName: string;
  validate?: (name: string) => string | undefined;
  onClose: () => void;
  onConfirm: (name: string) => Promise<boolean>;
}

export function RenameModal({ title, label, currentName, validate, onClose, onConfirm }: Props) {
  const { t } = useTranslation();
  const [name, setName] = useState(currentName);
  const [saving, setSaving] = useState(false);

  const wanted = name.trim();
  const unchanged = !wanted || wanted === currentName;
  const error = unchanged ? undefined : validate?.(wanted);
  const blocked = saving || unchanged || !!error;

  const submit = async () => {
    if (blocked) return;
    setSaving(true);
    const done = await onConfirm(wanted);
    setSaving(false);
    if (done) onClose();
  };

  return (
    <Modal
      title={title}
      titleIcon={<Icon icon="solar:pen-bold" className="w-5 h-5" />}
      onClose={onClose}
      width="md"
      closeOnClickOutside={!saving}
      footer={
        <div className="flex justify-between">
          <Button variant="secondary" size="md" className="text-base" onClick={onClose} disabled={saving}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="default"
            size="md"
            className="text-base"
            onClick={() => void submit()}
            disabled={blocked}
            icon={
              <Icon
                icon={saving ? "svg-spinners:ring-resize" : "solar:pen-bold"}
                className="w-5 h-5 text-white"
              />
            }
          >
            {t("clips.gallery.rename")}
          </Button>
        </div>
      }
    >
      <div className="space-y-6 p-6">
        <p className="text-center font-minecraft text-xs tracking-wide text-white/60 normal-case">
          {currentName}
        </p>

        <div>
          <label className="mb-2 block font-smallcaps text-base text-white">
            {label}
          </label>
          <SearchStyleInput
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={currentName}
            disabled={saving}
            error={error}
            autoFocus
            onFocus={(event) => event.currentTarget.select()}
            onKeyDown={(event) => {
              if (event.key === "Enter") void submit();
            }}
          />
        </div>
      </div>
    </Modal>
  );
}
