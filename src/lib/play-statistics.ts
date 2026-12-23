import type { PlayedWorld, PlaySession, PlayStatistics } from "../types/play-statistics";

export const PERIODS = ["today", "week", "month", "all"] as const;
export type Period = (typeof PERIODS)[number];

export interface PlayedProfile {
  id: string;
  name: string;
  playtime_seconds?: number;
}

export interface StatisticsFilter {
  period: Period;
  excludedProfiles: string[];
  excludedWorlds: string[];
}

export interface Ranked {
  key: string;
  label: string;
  value: number;
}

export interface WorldTotals {
  mined: number;
  jumps: number;
  mobKills: number;
  deaths: number;
  topBlock: string | null;
}

export interface StatisticsSummary {
  playTimeMs: number;
  profiles: Ranked[];
  servers: Ranked[];
  versions: Ranked[];
  worlds: WorldTotals;
}

export const worldKey = (world: Pick<PlayedWorld, "profileId" | "folder">) => `${world.profileId}/${world.folder}`;

export function periodStart(period: Period, now: Date): number {
  if (period === "all") return 0;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === "week") start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  if (period === "month") start.setDate(1);
  return start.getTime();
}

export function blockName(id: string): string {
  return id
    .slice(id.indexOf(":") + 1)
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function playedProfiles(profiles: PlayedProfile[], { sessions, worlds }: PlayStatistics): PlayedProfile[] {
  const withData = new Set([...sessions, ...worlds].map((entry) => entry.profileId));
  const known = new Map(
    profiles.filter((profile) => profile.playtime_seconds || withData.has(profile.id)).map((profile) => [profile.id, profile]),
  );
  for (const { profileId, profileName } of sessions) {
    if (!known.has(profileId)) known.set(profileId, { id: profileId, name: profileName ?? profileId });
  }
  return [...known.values()];
}

export function summarize(
  { sessions, worlds }: PlayStatistics,
  profiles: PlayedProfile[],
  filter: StatisticsFilter,
  now: Date,
): StatisticsSummary {
  const start = periodStart(filter.period, now);
  const timeSince = (from: number, to: number) => Math.max(0, to - Math.max(from, start));
  const perProfile = new Map<string, number>();
  const perServer = new Map<string, number>();
  const perVersion = new Map<string, number>();

  for (const session of sessions) {
    if (filter.excludedProfiles.includes(session.profileId)) continue;
    const played = timeSince(session.startedAt, session.endedAt);
    add(perProfile, session.profileId, played);
    if (session.minecraftVersion) add(perVersion, session.minecraftVersion, played);
    for (const stay of session.servers) add(perServer, stay.server.toLowerCase(), timeSince(stay.joinedAt, stay.leftAt));
  }

  const included = playedProfiles(profiles, { sessions, worlds }).filter((profile) => !filter.excludedProfiles.includes(profile.id));
  if (filter.period === "all") {
    for (const { id, playtime_seconds = 0 } of included) {
      perProfile.set(id, Math.max(perProfile.get(id) ?? 0, playtime_seconds * 1000));
    }
  }
  const names = new Map(included.map((profile) => [profile.id, profile.name]));

  return {
    playTimeMs: [...perProfile.values()].reduce((sum, value) => sum + value, 0),
    profiles: ranked(perProfile, (id) => names.get(id) ?? id),
    servers: ranked(perServer),
    versions: ranked(perVersion),
    worlds: worldTotals(
      worlds.filter(
        (world) => !filter.excludedProfiles.includes(world.profileId) && !filter.excludedWorlds.includes(worldKey(world)),
      ),
    ),
  };
}

function worldTotals(worlds: PlayedWorld[]): WorldTotals {
  const totals: WorldTotals = { mined: 0, jumps: 0, mobKills: 0, deaths: 0, topBlock: null };
  const blocks = new Map<string, number>();
  for (const world of worlds) {
    totals.jumps += world.jumps;
    totals.mobKills += world.mobKills;
    totals.deaths += world.deaths;
    for (const [block, count] of Object.entries(world.mined)) {
      totals.mined += count;
      add(blocks, block, count);
    }
  }
  totals.topBlock = ranked(blocks)[0]?.key ?? null;
  return totals;
}

function add(sums: Map<string, number>, key: string, value: number) {
  if (value > 0) sums.set(key, (sums.get(key) ?? 0) + value);
}

function ranked(sums: Map<string, number>, label = (key: string) => key): Ranked[] {
  return [...sums]
    .filter(([, value]) => value > 0)
    .sort(([, a], [, b]) => b - a)
    .map(([key, value]) => ({ key, label: label(key), value }));
}
