import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "@iconify/react";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/buttons/Button";
import { Checkbox } from "../ui/Checkbox";
import { leaveOut, takeAlong } from "../../lib/server-mods";
import type { ServerModChoice, ServerModReview } from "../../types/profile";

interface ExportServerModsModalProps {
  review: ServerModReview;
  onExport: (leftOutMods: string[]) => void;
  onRetry: () => void;
  onClose: () => void;
}

export function ExportServerModsModal({ review, onExport, onRetry, onClose }: ExportServerModsModalProps) {
  const { t } = useTranslation();
  const { mods, missing_mods: missingMods, modrinth_reachable: modrinthReachable } = review;
  const [taken, setTaken] = useState<ReadonlySet<string>>(
    () => new Set(mods.filter((mod) => !mod.left_out).map((mod) => mod.file_name)),
  );

  const toggle = (fileName: string) =>
    setTaken((current) => (current.has(fileName) ? leaveOut(current, fileName) : takeAlong(mods, current, fileName)));

  const renderMods = (entries: ServerModChoice[]) =>
    entries.map((mod) => (
      <ModRow key={mod.file_name} mod={mod} taken={taken.has(mod.file_name)} onToggle={() => toggle(mod.file_name)} />
    ));

  const leftOutMods = mods.filter((mod) => mod.left_out);
  const unsureMods = mods.filter((mod) => !mod.left_out);

  const footer = (
    <div className="flex flex-wrap justify-end gap-3">
      <Button variant="secondary" onClick={onClose} size="md">
        {t("common.cancel")}
      </Button>
      {missingMods.length > 0 && (
        <Button
          variant="secondary"
          onClick={onRetry}
          size="md"
          icon={<Icon icon="solar:refresh-bold" className="h-5 w-5" />}
        >
          {t("export.missing_mods.retry")}
        </Button>
      )}
      <Button
        onClick={() => onExport(mods.filter((mod) => !taken.has(mod.file_name)).map((mod) => mod.file_name))}
        size="md"
        icon={<Icon icon="solar:export-bold" className="h-5 w-5" />}
      >
        {missingMods.length > 0 ? t("export.missing_mods.export_anyway") : t("export.export_profile")}
      </Button>
    </div>
  );

  return (
    <Modal
      title={t("export.server_mods.title")}
      titleIcon={<Icon icon="solar:server-bold" className="h-6 w-6" />}
      onClose={onClose}
      width="lg"
      footer={footer}
    >
      <div className="space-y-6 p-6">
        {!modrinthReachable && (
          <p className="flex items-start gap-2 font-minecraft text-base leading-snug text-yellow-400">
            <Icon icon="solar:danger-triangle-bold" className="mt-0.5 h-5 w-5 shrink-0" />
            {t("export.server_mods.offline")}
          </p>
        )}
        {missingMods.length > 0 && (
          <ModSection
            title={t("export.missing_mods.title")}
            text={t("export.missing_mods.message", { count: missingMods.length })}
          >
            {missingMods.map(({ name }, index) => (
              <li key={index} className="break-words px-3 py-2 font-minecraft text-base leading-snug text-white">
                {name}
              </li>
            ))}
          </ModSection>
        )}
        {leftOutMods.length > 0 && (
          <ModSection
            title={`${t("export.server_mods.left_out_title")} (${leftOutMods.length})`}
            text={t("export.server_mods.left_out_text")}
          >
            {renderMods(leftOutMods)}
          </ModSection>
        )}
        {unsureMods.length > 0 && (
          <ModSection
            title={`${t("export.server_mods.unsure_title")} (${unsureMods.length})`}
            text={t("export.server_mods.unsure_text")}
          >
            {renderMods(unsureMods)}
          </ModSection>
        )}
      </div>
    </Modal>
  );
}

function ModSection({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="font-smallcaps text-base text-white">{title}</h3>
      <p className="mb-3 mt-1 font-minecraft text-sm leading-snug text-white/70">{text}</p>
      <ul className="divide-y divide-white/10 rounded-lg border border-white/10 bg-black/20">{children}</ul>
    </section>
  );
}

function ModRow({ mod, taken, onToggle }: { mod: ServerModChoice; taken: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <li
      onClick={onToggle}
      title={mod.file_name}
      className="flex cursor-pointer items-center gap-3 px-3 py-2 transition-colors hover:bg-white/5"
    >
      <Checkbox
        checked={taken}
        onChange={onToggle}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
        aria-label={mod.name}
        customSize="xs"
      />
      <div className="min-w-0 font-minecraft leading-snug">
        <span className="block break-words text-base text-white">{mod.name}</span>
        <span className="block text-sm text-white/50">{t(`export.server_mods.reason.${mod.reason}`)}</span>
      </div>
    </li>
  );
}
