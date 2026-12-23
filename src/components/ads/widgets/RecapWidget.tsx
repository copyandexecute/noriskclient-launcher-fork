import { useEffect, useMemo, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Icon } from "@iconify/react";
import { useTranslation } from "react-i18next";
import { useAsyncResource } from "../../../hooks/useAsyncResource";
import { getPlayRecap } from "../../../services/process-service";
import { useStreamerMode } from "../../../store/streamer-mode-store";
import { useThemeStore } from "../../../store/useThemeStore";
import { EventType, type EventPayload } from "../../../types/events";
import type { PlayRecap, ServerPlaytime } from "../../../types/playRecap";
import { formatPlaytime } from "../../../utils/format-relative-time";
import { Redacted } from "../../ui/Redacted";
import { hasOlderMonth, recapMonth } from "./recap-month";
import { WidgetLoading, WidgetMessage } from "./WidgetParts";

const NOTHING_PLAYED: PlayRecap = { seconds: 0, starts: 0, servers: [], first_session_at: null };

function useFinishedGames(): number {
  const [finished, setFinished] = useState(0);
  useEffect(() => {
    const unlisten = listen<EventPayload>("state_event", ({ payload }) => {
      if (payload.event_type === EventType.MinecraftProcessExited) setFinished((count) => count + 1);
    });
    return () => {
      void unlisten.then((stop) => stop());
    };
  }, []);
  return finished;
}

export function RecapWidget() {
  const { t, i18n } = useTranslation();
  const [monthsAgo, setMonthsAgo] = useState(0);
  const finishedGames = useFinishedGames();
  const month = useMemo(() => recapMonth(new Date(), monthsAgo), [monthsAgo, finishedGames]);
  const { data: recap, loading } = useAsyncResource(() => getPlayRecap(month.from, month.to), [month], NOTHING_PLAYED);

  return (
    <div className="h-full flex flex-col gap-1.5 font-minecraft">
      <div className="flex items-center justify-between">
        <MonthButton
          icon="solar:alt-arrow-left-linear"
          label={t("rail_widgets.recap.previous")}
          disabled={!hasOlderMonth(month, recap.first_session_at)}
          onClick={() => setMonthsAgo(monthsAgo + 1)}
        />
        <span className="text-sm text-white/70">
          {month.from.toLocaleDateString(i18n.language, { month: "long", year: "numeric" })}
        </span>
        <MonthButton
          icon="solar:alt-arrow-right-linear"
          label={t("rail_widgets.recap.next")}
          disabled={monthsAgo === 0}
          onClick={() => setMonthsAgo(monthsAgo - 1)}
        />
      </div>
      <div className="flex-1 min-h-0">
        {loading ? (
          <WidgetLoading />
        ) : recap.starts === 0 ? (
          <WidgetMessage icon="solar:chart-2-bold" text={t("rail_widgets.recap.empty")} />
        ) : (
          <RecapDetails recap={recap} />
        )}
      </div>
    </div>
  );
}

function RecapDetails({ recap }: { recap: PlayRecap }) {
  const { t, i18n } = useTranslation();
  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-2 gap-1.5">
        <RecapStat label={t("rail_widgets.recap.playtime")} value={formatPlaytime(recap.seconds)} />
        <RecapStat label={t("rail_widgets.recap.starts")} value={recap.starts.toLocaleString(i18n.language)} />
      </div>
      <div className="text-[11px] text-white/40">{t("rail_widgets.recap.servers")}</div>
      {recap.servers.length === 0 && <div className="text-sm text-white/60">{t("rail_widgets.recap.no_servers")}</div>}
      {recap.servers.map((entry, index) => (
        <ServerBar key={entry.server} entry={entry} rank={index + 1} longest={recap.servers[0].seconds} />
      ))}
    </div>
  );
}

function RecapStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 px-2 py-1 rounded bg-black/40">
      <div className="text-lg text-white tabular-nums truncate">{value}</div>
      <div className="text-[11px] text-white/40 truncate">{label}</div>
    </div>
  );
}

function ServerBar({ entry, rank, longest }: { entry: ServerPlaytime; rank: number; longest: number }) {
  const accent = useThemeStore((state) => state.accentColor.value);
  const streamerMode = useStreamerMode();
  return (
    <div className="relative flex items-center gap-2 px-2 py-1 rounded overflow-hidden bg-white/5 text-sm">
      <div className="absolute inset-y-0 left-0" style={{ width: `${(entry.seconds / longest) * 100}%`, background: `${accent}40` }} />
      <span className="relative text-white/40 tabular-nums">{rank}</span>
      <span className="relative flex-1 min-w-0 text-white truncate">{streamerMode ? <Redacted /> : entry.server}</span>
      <span className="relative text-[11px] text-white/60 tabular-nums">{formatPlaytime(entry.seconds)}</span>
    </div>
  );
}

interface MonthButtonProps {
  icon: string;
  label: string;
  disabled: boolean;
  onClick: () => void;
}

function MonthButton({ icon, label, disabled, onClick }: MonthButtonProps) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="w-6 h-6 flex items-center justify-center text-white/60 hover:text-white disabled:opacity-20"
    >
      <Icon icon={icon} className="w-4 h-4" />
    </button>
  );
}
