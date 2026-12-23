import { useMemo, useState, type ReactNode } from "react";
import { Icon } from "@iconify/react";
import { toast } from "react-hot-toast";
import { useTranslation } from "react-i18next";
import type { SnapshotCosmetic } from "@noriskclient/nrc-skin-renderer/snapshot";
import { useActiveSkinTexture, type ActiveSkinTexture } from "../../hooks/useActiveSkinTexture";
import { useAsyncResource } from "../../hooks/useAsyncResource";
import { useSkinPreview } from "../../hooks/useSkinPreview";
import { cn } from "../../lib/utils";
import { invalidateEquippedCosmetics } from "../../services/cosmetic-cache";
import { equipOutfit, getOutfits, type Outfit } from "../../services/cosmetic-equip-service";
import { useThemeStore } from "../../store/useThemeStore";
import { translateApiError } from "../../utils/nrc-error-translations";
import { RailPanel } from "../ads/AdRail";
import { PlayerPreview3D } from "../launcher/PlayerPreview3D";
import { SkinViewer } from "../launcher/SkinViewer";
import { AccentButton } from "../ui/AccentButton";
import { StatusMessage } from "../ui/StatusMessage";

const NO_OUTFITS: Outfit[] = [];
const DEFAULT_SKIN: ActiveSkinTexture = { textureUrl: "/skins/steve.png", variant: "slim", loading: false };
const PREVIEW_WIDTH = 120;
const PREVIEW_HEIGHT = 190;

const loadOutfits = () =>
  getOutfits().catch((error: unknown) => {
    throw new Error(translateApiError(error));
  });

const toSnapshotCosmetics = ({ cosmetics }: Outfit): SnapshotCosmetic[] =>
  cosmetics.map(({ cosmeticId, type, urls }) => ({ id: cosmeticId, type, urls }));

interface OutfitCardProps {
  outfit: Outfit;
  skin: ActiveSkinTexture;
  worn: boolean;
  selected: boolean;
  onSelect: () => void;
}

function OutfitCard({ outfit, skin, worn, selected, onSelect }: OutfitCardProps) {
  const { t } = useTranslation();
  const accentColor = useThemeStore((state) => state.accentColor);
  const cosmetics = useMemo(() => toSnapshotCosmetics(outfit), [outfit]);
  const { url, loading } = useSkinPreview(!skin.loading, {
    textureUrl: skin.textureUrl,
    variant: skin.variant,
    cosmetics,
    width: PREVIEW_WIDTH,
    height: PREVIEW_HEIGHT,
  });

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      style={selected ? { backgroundColor: `${accentColor.value}20`, borderColor: accentColor.value } : undefined}
      className="flex flex-col items-center gap-3 p-3 overflow-hidden rounded-lg bg-black/20 border border-white/10 hover:border-white/30 transition-colors font-minecraft"
    >
      <div className="flex items-center justify-center" style={{ width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT }}>
        {loading || skin.loading ? (
          <Icon icon="svg-spinners:ring-resize" className="w-8 h-8 text-white/50" />
        ) : (
          <SkinViewer skinUrl={url} width={PREVIEW_WIDTH} height={PREVIEW_HEIGHT} fill className="block" />
        )}
      </div>
      <span className="w-full truncate text-center text-base text-white normal-case" title={outfit.name}>
        {outfit.name}
      </span>
      <span className={cn("flex items-center gap-1 text-xs text-green-400", !worn && "invisible")}>
        <Icon icon="solar:check-circle-bold" className="w-3 h-3" />
        {t("outfits.worn")}
      </span>
    </button>
  );
}

interface OutfitsViewProps {
  viewSwitch: ReactNode;
}

export function OutfitsView({ viewSwitch }: OutfitsViewProps) {
  const { t } = useTranslation();
  const ownSkin = useActiveSkinTexture();
  const skin = ownSkin.loading || ownSkin.textureUrl ? ownSkin : DEFAULT_SKIN;
  const { data: outfits, loading, error } = useAsyncResource(loadOutfits, [], NO_OUTFITS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [changedTo, setChangedTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const wornId = changedTo ?? outfits.find((outfit) => outfit.active)?.id;
  const selected = outfits.find((outfit) => outfit.id === (selectedId ?? wornId)) ?? outfits[0];
  const cosmetics = useMemo(() => (selected ? toSnapshotCosmetics(selected) : []), [selected]);
  const isWorn = selected?.id === wornId;

  const wear = async (outfit: Outfit) => {
    setBusy(true);
    try {
      await equipOutfit(outfit.id);
      setChangedTo(outfit.id);
      invalidateEquippedCosmetics();
      toast.success(t("outfits.equipped", { name: outfit.name }));
    } catch (err) {
      toast.error(t("outfits.failed", { error: translateApiError(err) }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden p-4">
      {selected && (
        <RailPanel>
          <PlayerPreview3D skinUrl={skin.textureUrl} variant={skin.variant} cosmetics={cosmetics} />
          <AccentButton disabled={busy || isWorn} onClick={() => void wear(selected)}>
            {busy ? t("outfits.wearing") : isWorn ? t("outfits.worn") : t("outfits.wear")}
          </AccentButton>
        </RailPanel>
      )}
      <div className="mb-6 pb-4 border-b border-white/10">{viewSwitch}</div>
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
        {loading ? (
          <p className="py-4 text-center text-sm font-smallcaps text-white/70">{t("outfits.loading")}</p>
        ) : error ? (
          <StatusMessage type="error" message={t("outfits.load_failed", { error: error.message })} />
        ) : outfits.length === 0 ? (
          <p className="py-4 text-center text-sm font-minecraft text-white/70">{t("outfits.empty")}</p>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(145px,1fr))] gap-3">
            {outfits.map((outfit) => (
              <OutfitCard
                key={outfit.id}
                outfit={outfit}
                skin={skin}
                worn={outfit.id === wornId}
                selected={outfit.id === selected?.id}
                onSelect={() => setSelectedId(outfit.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
