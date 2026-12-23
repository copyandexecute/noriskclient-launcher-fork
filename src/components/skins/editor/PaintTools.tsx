import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { cn } from "../../../lib/utils";
import { FieldLabel, SegmentedControl } from "../../ui/SegmentedControl";
import { ToggleButton } from "./ToggleButton";

export type PaintTool = "pencil" | "fill" | "picker" | "eraser";

const TOOLS: { id: PaintTool; icon: string }[] = [
  { id: "pencil", icon: "lucide:pencil" },
  { id: "fill", icon: "lucide:paint-bucket" },
  { id: "picker", icon: "lucide:pipette" },
  { id: "eraser", icon: "lucide:eraser" },
];
const BRUSH_SIZES = ["1", "2", "3", "4"].map((size) => ({ value: size, label: size }));
const BASIC_COLORS = [
  "#FFFFFF", "#9D9D97", "#474F52", "#1D1D21", "#835432", "#B02E26", "#F9801D", "#FED83D",
  "#80C71F", "#5E7C16", "#169C9C", "#3AB3DA", "#3C44AA", "#8932B8", "#F38BAA", "#E0AC69",
];

interface PaintToolsProps {
  tool: PaintTool;
  size: number;
  color: string;
  recentColors: string[];
  canErase: boolean;
  onTool: (tool: PaintTool) => void;
  onSize: (size: number) => void;
  onColor: (color: string) => void;
  onOpenColorPicker: () => void;
}

export function PaintTools({
  tool,
  size,
  color,
  recentColors,
  canErase,
  onTool,
  onSize,
  onColor,
  onOpenColorPicker,
}: PaintToolsProps) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-4 gap-1">
        {TOOLS.map(({ id, icon }) => {
          const disabled = id === "eraser" && !canErase;
          const label = disabled ? t("skins.editor.eraserOuterOnly") : t(`skins.editor.tool.${id}`);
          return (
            <ToggleButton
              key={id}
              label={label}
              active={tool === id}
              disabled={disabled}
              className="h-10"
              onClick={() => onTool(id)}
            >
              <Icon icon={icon} className="w-4 h-4" />
            </ToggleButton>
          );
        })}
      </div>

      <div className="flex flex-col gap-1.5">
        <FieldLabel>{t("skins.editor.brushSize")}</FieldLabel>
        <SegmentedControl
          stretch
          options={BRUSH_SIZES}
          value={String(size)}
          onChange={(next) => onSize(Number(next))}
          disabled={tool === "fill" || tool === "picker"}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <FieldLabel>{t("skins.editor.color")}</FieldLabel>
        <button
          type="button"
          onClick={onOpenColorPicker}
          className="flex items-center gap-2 p-1.5 rounded-md bg-black/30 border border-white/10 hover:border-white/30 transition-colors"
        >
          <span className="w-7 h-7 rounded border border-white/30" style={{ backgroundColor: color }} />
          <span className="font-minecraft text-sm text-white/80">{color}</span>
        </button>
        <Swatches colors={BASIC_COLORS} selected={color} onColor={onColor} />
      </div>

      {recentColors.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <FieldLabel>{t("skins.editor.savedColors")}</FieldLabel>
          <Swatches colors={recentColors} selected={color} onColor={onColor} />
        </div>
      )}
    </div>
  );
}

interface SwatchesProps {
  colors: string[];
  selected: string;
  onColor: (color: string) => void;
}

function Swatches({ colors, selected, onColor }: SwatchesProps) {
  return (
    <div className="grid grid-cols-8 gap-1">
      {colors.map((color) => (
        <button
          key={color}
          type="button"
          title={color}
          aria-label={color}
          onClick={() => onColor(color)}
          className={cn(
            "aspect-square rounded-sm border",
            color === selected ? "border-white" : "border-white/15 hover:border-white/60",
          )}
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  );
}
