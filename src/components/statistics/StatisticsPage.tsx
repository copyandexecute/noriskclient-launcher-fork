import { useEffect, useMemo, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Icon } from "@iconify/react";
import { useAsyncResource } from "../../hooks/useAsyncResource";
import { blockName, PERIODS, playedProfiles, summarize, type Ranked, type WorldTotals } from "../../lib/play-statistics";
import { isMasked } from "../../lib/streamer-mode";
import { getPlayStatistics } from "../../services/play-statistics-service";
import { usePlayStatisticsStore } from "../../store/play-statistics-store";
import { useProfileStore } from "../../store/profile-store";
import { useStreamerMode } from "../../store/streamer-mode-store";
import { useThemeStore } from "../../store/useThemeStore";
import type { PlayStatistics } from "../../types/play-statistics";
import { setDiscordState } from "../../utils/discordRpc";
import { parseErrorMessage } from "../../utils/error-utils";
import { formatPlaytime } from "../../utils/format-relative-time";
import { RailPanel } from "../ads/AdRail";
import { displayAddress } from "../ads/widgets/server-list";
import { ErrorMessage } from "../ui/ErrorMessage";
import { Redacted } from "../ui/Redacted";
import { SegmentedControl } from "../ui/SegmentedControl";
import { StatisticsFilterPanel } from "./StatisticsFilterPanel";

const NOTHING: PlayStatistics = { sessions: [], worlds: [] };
const VISIBLE_ROWS = 6;

export function StatisticsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const profiles = useProfileStore((state) => state.profiles);
  const { period, excludedProfiles, excludedWorlds, setPeriod } = usePlayStatisticsStore();
  const { data, loading, error } = useAsyncResource(getPlayStatistics, [], NOTHING, { cacheKey: "play-statistics" });

  useEffect(() => {
    void setDiscordState("Viewing Statistics");
  }, []);

  const summary = useMemo(
    () => summarize(data, profiles, { period, excludedProfiles, excludedWorlds }, new Date()),
    [data, profiles, period, excludedProfiles, excludedWorlds],
  );
  const listed = useMemo(() => playedProfiles(profiles, data), [profiles, data]);

  return (
    <div className="h-full flex flex-col overflow-hidden select-none font-minecraft normal-case">
      <RailPanel>
        <StatisticsFilterPanel profiles={listed} worlds={data.worlds} />
      </RailPanel>
      <div className="flex items-center px-5 h-11 border-b border-white/5 flex-shrink-0">
        <button
          onClick={() => navigate("/profiles")}
          className="flex items-center gap-2 text-xs uppercase tracking-wider text-white/60 hover:text-white transition-colors"
        >
          <Icon icon="solar:arrow-left-linear" className="w-4 h-4" />
          {t("profiles.back")}
          <span className="text-white/30">/</span>
          <span className="text-white/80">{t("statistics.title")}</span>
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 space-y-4">
        {error && <ErrorMessage message={parseErrorMessage(error)} />}
        <SegmentedControl
          stretch
          ariaLabel={t("statistics.period")}
          value={period}
          onChange={setPeriod}
          options={PERIODS.map((value) => ({ value, label: t(`statistics.period.${value}`) }))}
        />
        <div className={`space-y-4 transition-opacity ${loading ? "opacity-40" : ""}`}>
          <div className="grid grid-cols-2 gap-3">
            <Highlight icon="solar:hourglass-bold" label={t("statistics.play_time")} value={formatPlaytime(summary.playTimeMs / 1000)} />
            <Highlight icon="solar:server-bold" label={t("statistics.favorite_server")} value={<ServerName address={summary.servers[0]?.key} />} />
            <Highlight icon="solar:box-minimalistic-bold" label={t("statistics.favorite_version")} value={summary.versions[0]?.label ?? "—"} />
            <Highlight
              icon="solar:widget-bold"
              label={t("statistics.top_block")}
              value={summary.worlds.topBlock ? blockName(summary.worlds.topBlock) : "—"}
            />
          </div>
          <Ranking title={t("statistics.profiles")} rows={summary.profiles} empty={t("statistics.nothing_played")} name={(row) => row.label} />
          <Ranking
            title={t("statistics.servers")}
            rows={summary.servers}
            empty={t("statistics.no_servers")}
            name={(row) => <ServerName address={row.key} />}
          />
          <WorldSection totals={summary.worlds} />
          <p className="text-xs leading-relaxed text-white/40">{t("statistics.tracking_hint")}</p>
        </div>
      </div>
    </div>
  );
}

function ServerName({ address }: { address?: string }) {
  const streamerMode = useStreamerMode();
  if (!address) return <>—</>;
  const shown = displayAddress(address, streamerMode);
  return isMasked(shown) ? <Redacted /> : <>{shown}</>;
}

function Highlight({ icon, label, value }: { icon: string; label: string; value: ReactNode }) {
  const accent = useThemeStore((state) => state.accentColor.value);
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-lg border border-white/10 bg-black/30 px-4 py-3">
      <Icon icon={icon} className="h-7 w-7 shrink-0" style={{ color: accent }} />
      <div className="min-w-0">
        <div className="truncate text-xs text-white/50">{label}</div>
        <div className="truncate text-lg text-white">{value}</div>
      </div>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-white/10 bg-black/30 px-4 py-3">
      <h2 className="text-sm text-white/80">{title}</h2>
      {hint && <p className="mt-0.5 text-xs text-white/40">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

interface RankingProps {
  title: string;
  rows: Ranked[];
  empty: string;
  name: (row: Ranked) => ReactNode;
}

function Ranking({ title, rows, empty, name }: RankingProps) {
  const accent = useThemeStore((state) => state.accentColor.value);
  return (
    <Section title={title}>
      {rows.length === 0 && <p className="text-xs text-white/40">{empty}</p>}
      <div className="space-y-2.5">
        {rows.slice(0, VISIBLE_ROWS).map((row) => (
          <div key={row.key}>
            <div className="mb-1 flex justify-between gap-3 text-sm text-white">
              <span className="truncate">{name(row)}</span>
              <span className="shrink-0 text-white/60">{formatPlaytime(row.value / 1000)}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full" style={{ width: `${(row.value / rows[0].value) * 100}%`, backgroundColor: accent }} />
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

function WorldSection({ totals }: { totals: WorldTotals }) {
  const { t, i18n } = useTranslation();
  const numbers = [
    { label: t("statistics.mined"), value: totals.mined },
    { label: t("statistics.jumps"), value: totals.jumps },
    { label: t("statistics.mob_kills"), value: totals.mobKills },
    { label: t("statistics.deaths"), value: totals.deaths },
  ];
  return (
    <Section title={t("statistics.worlds")} hint={t("statistics.worlds_hint")}>
      <div className="grid grid-cols-4 gap-3">
        {numbers.map(({ label, value }) => (
          <div key={label} className="min-w-0">
            <div className="truncate text-lg text-white">{value.toLocaleString(i18n.language)}</div>
            <div className="text-xs text-white/50">{label}</div>
          </div>
        ))}
      </div>
    </Section>
  );
}
