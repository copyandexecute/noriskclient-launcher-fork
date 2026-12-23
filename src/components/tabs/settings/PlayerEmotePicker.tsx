import { invoke } from "@tauri-apps/api/core";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { useAsyncResource } from "../../../hooks/useAsyncResource";
import { emoteLabel } from "../../../lib/emote-label";
import { useQualitySettingsStore } from "../../../store/quality-settings-store";
import { Combobox } from "../../ui/Combobox";

const NO_EMOTES: string[] = [];

export function PlayerEmotePicker({ disabled }: { disabled: boolean }) {
  const { t } = useTranslation();
  const { playerEmote, setPlayerEmote } = useQualitySettingsStore();
  const { data: slugs } = useAsyncResource<string[]>(() => invoke("get_emote_slugs"), [], NO_EMOTES);
  const slugByLabel = useMemo(() => new Map(slugs.map((slug) => [emoteLabel(slug), slug])), [slugs]);
  const labels = useMemo(() => [...slugByLabel.keys()], [slugByLabel]);

  return (
    <Combobox
      className="w-56"
      value={playerEmote ? emoteLabel(playerEmote) : ""}
      onChange={(label) => setPlayerEmote(slugByLabel.get(label) ?? "")}
      options={labels}
      maxVisible={labels.length}
      placeholder={t("settings.background.player_emote.automatic")}
      disabled={disabled}
      allowClear
      selectOnly
    />
  );
}
