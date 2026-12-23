import { useTranslation } from "react-i18next";
import { CheckboxV2 } from "../../../../ui/CheckboxV2";

interface TileSelectBoxProps {
  selectMode: boolean;
  isSelected: boolean;
  onToggle: () => void;
}

export function TileSelectBox({ selectMode, isSelected, onToggle }: TileSelectBoxProps) {
  const { t } = useTranslation();
  return (
    <div
      className={`absolute bottom-0.5 left-0.5 z-10 rounded bg-black/70 ring-1 ring-white/40 transition-opacity ${
        selectMode || isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
      }`}
    >
      <CheckboxV2
        checked={isSelected}
        onChange={onToggle}
        tooltip={isSelected ? t("profiles.v3.tile.deselect") : t("profiles.v3.tile.select")}
      />
    </div>
  );
}
