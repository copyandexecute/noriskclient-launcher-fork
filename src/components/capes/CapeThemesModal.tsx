import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/buttons/Button";
import { setCapeThemes } from "../../services/cape-service";
import { translateApiError } from "../../utils/nrc-error-translations";
import type { CosmeticCape } from "../../types/noriskCapes";
import { CapeThemeChips, MAX_THEMES_PER_CAPE, toggleTheme } from "./CapeThemeChips";

interface CapeThemesModalProps {
  cape: CosmeticCape;
  themes: string[];
  onSaved: (themes: string[]) => void;
  onClose: () => void;
}

export function CapeThemesModal({ cape, themes, onSaved, onClose }: CapeThemesModalProps) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState(cape.themes ?? []);
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await setCapeThemes(cape._id, selected);
      toast.success(t("capes.themes.saved"));
      onSaved(selected);
    } catch (error) {
      console.error("Error saving cape themes:", error);
      toast.error(translateApiError(error, t("capes.themes.failedToSave")));
      setIsSaving(false);
    }
  };

  return (
    <Modal title={t("capes.themes.edit")} onClose={onClose} width="sm" variant="flat">
      <div className="p-4">
        <p className="text-white/80 mb-4 text-center font-minecraft">{t("capes.themes.hint", { max: MAX_THEMES_PER_CAPE })}</p>
        <CapeThemeChips
          themes={themes}
          selected={selected}
          max={MAX_THEMES_PER_CAPE}
          disabled={isSaving}
          onToggle={(theme) => setSelected(toggleTheme(selected, theme))}
          className="justify-center mb-6"
        />
        <div className="flex justify-center gap-4">
          <Button onClick={handleSave} variant="flat" disabled={isSaving} size="md">
            {t("common.save")}
          </Button>
          <Button onClick={onClose} variant="flat-secondary" disabled={isSaving} size="md">
            {t("common.cancel")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
