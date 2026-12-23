import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "@iconify/react";
import { toast } from "react-hot-toast";
import { FlatSkin, SkinRenderer } from "@noriskclient/nrc-skin-renderer/react";
import type { MinecraftSkin, SkinVariant } from "../../../types/localSkin";
import {
  SKIN_FACES,
  SKIN_PARTS,
  changeVariant,
  type SkinFace,
  type SkinLayer,
  type SkinPart,
  type SkinPixels,
} from "../../../lib/skin-canvas";
import { loadSkinPixels, skinPixelsToUrl } from "../../../lib/skin-image";
import { commit, redo, startHistory, undo, type EditHistory } from "../../../lib/edit-history";
import { useConfirmDialog } from "../../../hooks/useConfirmDialog";
import { useGlobalModal } from "../../../hooks/useGlobalModal";
import { useRecentColors } from "../../../hooks/useRecentColors";
import { parseErrorMessage } from "../../../utils/error-utils";
import { ColorPickerModal } from "../../modals/ColorPickerModal";
import { WebGLBoundary } from "../../WebGLBoundary";
import { Modal } from "../../ui/Modal";
import { Button } from "../../ui/buttons/Button";
import { IconButton } from "../../ui/buttons/IconButton";
import { SearchStyleInput } from "../../ui/Input";
import { SegmentedControl } from "../../ui/SegmentedControl";
import { PaintArea } from "./PaintArea";
import { PaintTools, type PaintTool } from "./PaintTools";
import { ToggleButton } from "./ToggleButton";

const TEMPLATE_SKIN = "/skins/steve.png";
const COLOR_PICKER_ID = "skin-editor-color-picker";
const FILL_STYLE = { position: "absolute", inset: 0 } as const;
const MIN_ZOOM = 1;
const MAX_ZOOM = 5;

interface Drawing {
  pixels: SkinPixels;
  variant: SkinVariant;
}

interface SkinEditorModalProps {
  skin: MinecraftSkin | null;
  onClose: () => void;
  onSave: (base64: string, name: string, variant: SkinVariant) => Promise<void>;
}

export function SkinEditorModal({ skin, onClose, onSave }: SkinEditorModalProps) {
  const { t } = useTranslation();
  const { showModal, hideModal } = useGlobalModal();
  const { confirm, confirmDialog } = useConfirmDialog();
  const { colors: recentColors, remember } = useRecentColors();
  const [history, setHistory] = useState<EditHistory<Drawing> | null>(null);
  const [name, setName] = useState(skin?.name ?? t("skins.editor.defaultName"));
  const [part, setPart] = useState<SkinPart>("head");
  const [layer, setLayer] = useState<SkinLayer>("base");
  const [tool, setTool] = useState<PaintTool>("pencil");
  const [size, setSize] = useState(1);
  const [color, setColor] = useState("#B02E26");
  const [zoom, setZoom] = useState(1.75);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    loadSkinPixels(skin ? `data:image/png;base64,${skin.base64_data}` : TEMPLATE_SKIN)
      .then((pixels) => {
        if (active) setHistory(startHistory({ pixels, variant: skin?.variant ?? "classic" }));
      })
      .catch((error) => {
        if (!active) return;
        toast.error(t("skins.failedToLoadPreview", { error: parseErrorMessage(error) }));
        onClose();
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.target instanceof HTMLInputElement) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      event.preventDefault();
      const step = key === "y" || event.shiftKey ? redo : undo;
      setHistory((current) => current && step(current));
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const drawing = history?.present;
  const isDirty = !!history && history.past.length > 0;
  const textureUrl = useMemo(() => drawing && skinPixelsToUrl(drawing.pixels), [drawing]);
  const faceLabels = useMemo(
    () => Object.fromEntries(SKIN_FACES.map((face) => [face, t(`skins.editor.face.${face}`)])) as Record<SkinFace, string>,
    [t],
  );

  const apply = (change: Partial<Drawing>) =>
    setHistory((current) => current && commit(current, { ...current.present, ...change }));

  const selectLayer = (next: SkinLayer) => {
    setLayer(next);
    if (next === "base" && tool === "eraser") setTool("pencil");
  };

  const paint = (pixels: SkinPixels) => {
    if (tool !== "eraser") remember(color);
    apply({ pixels });
  };

  const pickColor = (picked: string) => {
    setColor(picked);
    setTool("pencil");
  };

  const openColorPicker = () =>
    showModal(
      COLOR_PICKER_ID,
      <ColorPickerModal
        initialColor={color}
        applyToTheme={false}
        onColorSelected={(picked) => setColor(picked.toUpperCase())}
        onClose={() => hideModal(COLOR_PICKER_ID)}
      />,
    );

  const handleClose = async () => {
    if (isDirty) {
      const discard = await confirm({
        title: t("skins.editor.discardTitle"),
        message: t("skins.editor.discardMessage"),
        confirmText: t("skins.editor.discard"),
        type: "danger",
      });
      if (!discard) return;
    }
    onClose();
  };

  const handleSave = async () => {
    if (!drawing || !textureUrl) return;
    setSaving(true);
    try {
      await onSave(textureUrl.slice(textureUrl.indexOf(",") + 1), name.trim(), drawing.variant);
    } catch (error) {
      toast.error(t("skins.failedToAddSkin", { error: parseErrorMessage(error) }));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={t("skins.editor.title")}
      onClose={() => void handleClose()}
      variant="flat"
      width="xl"
      closeOnClickOutside={false}
      headerActions={
        <>
          <IconButton
            variant="ghost"
            size="sm"
            icon={<Icon icon="lucide:undo-2" />}
            title={t("skins.editor.undo")}
            aria-label={t("skins.editor.undo")}
            disabled={!history?.past.length}
            onClick={() => setHistory((current) => current && undo(current))}
          />
          <IconButton
            variant="ghost"
            size="sm"
            icon={<Icon icon="lucide:redo-2" />}
            title={t("skins.editor.redo")}
            aria-label={t("skins.editor.redo")}
            disabled={!history?.future.length}
            onClick={() => setHistory((current) => current && redo(current))}
          />
        </>
      }
      footer={
        <div className="flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <SearchStyleInput
              icon="solar:pen-bold"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("skins.enterSkinName")}
              aria-label={t("skins.skinName")}
              disabled={saving}
            />
          </div>
          <Button variant="flat" size="sm" onClick={() => void handleSave()} disabled={saving || !isDirty || !name.trim()}>
            {saving ? t("skins.saving") : t("skins.editor.saveAsNew")}
          </Button>
        </div>
      }
    >
      {confirmDialog}
      {!drawing ? (
        <div className="h-96 flex items-center justify-center">
          <Icon icon="svg-spinners:ring-resize" className="w-8 h-8 text-white/70" />
        </div>
      ) : (
        <div className="px-6 pt-4 flex gap-5">
          <div className="w-48 shrink-0">
            <PaintTools
              tool={tool}
              size={size}
              color={color}
              recentColors={recentColors}
              canErase={layer === "outer"}
              onTool={setTool}
              onSize={setSize}
              onColor={setColor}
              onOpenColorPicker={openColorPicker}
            />
          </div>

          <div className="flex-1 min-w-0 flex flex-col gap-3">
            <div className="grid grid-cols-3 gap-1">
              {SKIN_PARTS.map((id) => (
                <ToggleButton
                  key={id}
                  label={t(`skins.editor.part.${id}`)}
                  active={part === id}
                  className="h-8 font-minecraft text-sm"
                  onClick={() => setPart(id)}
                >
                  <span className="truncate px-1">{t(`skins.editor.part.${id}`)}</span>
                </ToggleButton>
              ))}
            </div>
            <SegmentedControl
              stretch
              value={layer}
              onChange={selectLayer}
              options={[
                { value: "base", label: t("skins.editor.layer.base") },
                { value: "outer", label: t("skins.editor.layer.outer") },
              ]}
            />
            <PaintArea
              pixels={drawing.pixels}
              part={part}
              layer={layer}
              variant={drawing.variant}
              tool={tool}
              size={size}
              color={color}
              faceLabels={faceLabels}
              onChange={paint}
              onPick={pickColor}
            />
          </div>

          <div className="w-56 shrink-0 flex flex-col gap-3">
            <div
              className="relative flex-1 min-h-[16rem] rounded-lg overflow-hidden bg-black/30 border border-white/10"
              onWheel={(event) =>
                setZoom((current) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current * (event.deltaY < 0 ? 1.1 : 1 / 1.1))))
              }
            >
              <WebGLBoundary
                label="skin editor preview"
                fallback={<FlatSkin textureUrl={textureUrl} variant={drawing.variant} />}
              >
                <SkinRenderer
                  key={drawing.variant}
                  textureUrl={textureUrl ?? null}
                  variant={drawing.variant}
                  zoom={zoom}
                  draggable
                  fps={30}
                  style={FILL_STYLE}
                />
              </WebGLBoundary>
            </div>
            <SegmentedControl
              stretch
              value={drawing.variant}
              onChange={(variant) => apply({ variant, pixels: changeVariant(drawing.pixels, drawing.variant, variant) })}
              options={[
                { value: "classic", label: t("skins.classic") },
                { value: "slim", label: t("skins.slim") },
              ]}
            />
          </div>
        </div>
      )}
    </Modal>
  );
}
