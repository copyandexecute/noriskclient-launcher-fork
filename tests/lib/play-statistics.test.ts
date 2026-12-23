import { test } from "node:test";
import assert from "node:assert/strict";
import { blockName, periodStart, summarize, type StatisticsFilter } from "../../src/lib/play-statistics.ts";
import type { PlaySession, PlayedWorld } from "../../src/types/play-statistics.ts";

const HOUR = 3_600_000;
const NOW = new Date(2026, 11, 23, 18);
const ALL: StatisticsFilter = { period: "all", excludedProfiles: [], excludedWorlds: [] };

const session = (profileId: string, startedAt: Date, hours: number, more: Partial<PlaySession> = {}): PlaySession => ({
  profileId,
  profileName: `Profile ${profileId}`,
  minecraftVersion: "1.21.11",
  startedAt: startedAt.getTime(),
  endedAt: startedAt.getTime() + hours * HOUR,
  servers: [],
  ...more,
});

const world = (profileId: string, folder: string, mined: Record<string, number>): PlayedWorld => ({
  profileId,
  folder,
  name: folder,
  jumps: 10,
  deaths: 1,
  mobKills: 2,
  mined,
});

test("the week starts on Monday and the month on the first", () => {
  assert.equal(periodStart("today", NOW), new Date(2026, 11, 23).getTime());
  assert.equal(periodStart("week", NOW), new Date(2026, 11, 21).getTime());
  assert.equal(periodStart("week", new Date(2026, 11, 27, 9)), new Date(2026, 11, 21).getTime());
  assert.equal(periodStart("month", NOW), new Date(2026, 11, 1).getTime());
});

test("a session over midnight counts only the part of today", () => {
  const sessions = [session("a", new Date(2026, 11, 22, 23), 3)];
  const summary = summarize({ sessions, worlds: [] }, [], { ...ALL, period: "today" }, NOW);
  assert.equal(summary.playTimeMs, 2 * HOUR);
});

test("time played before sessions were recorded counts only overall", () => {
  const data = { sessions: [session("a", new Date(2026, 11, 23, 10), 2)], worlds: [] };
  const profiles = [{ id: "a", name: "Survival", playtime_seconds: 10 * 3600 }];
  assert.equal(summarize(data, profiles, ALL, NOW).playTimeMs, 10 * HOUR);
  assert.equal(summarize(data, profiles, { ...ALL, period: "month" }, NOW).playTimeMs, 2 * HOUR);
});

test("visits to one server are added up, however its name is written", () => {
  const start = new Date(2026, 11, 23, 10).getTime();
  const servers = [
    { server: "gommehd.net", joinedAt: start, leftAt: start + 2 * HOUR },
    { server: "hypixel.net", joinedAt: start + 2 * HOUR, leftAt: start + 4 * HOUR },
    { server: "Hypixel.net", joinedAt: start + 4 * HOUR, leftAt: start + 5 * HOUR },
  ];
  const { servers: ranked } = summarize({ sessions: [session("a", new Date(start), 5, { servers })], worlds: [] }, [], ALL, NOW);
  assert.deepEqual(ranked.map(({ key, value }) => [key, value / HOUR]), [["hypixel.net", 3], ["gommehd.net", 2]]);
});

test("excluded profiles and worlds do not count", () => {
  const data = {
    sessions: [session("a", new Date(2026, 11, 23, 10), 2), session("b", new Date(2026, 11, 23, 13), 3)],
    worlds: [world("a", "Home", { "minecraft:stone": 5 }), world("a", "Test", { "minecraft:dirt": 900 }), world("b", "Home", { "minecraft:sand": 700 })],
  };
  const summary = summarize(data, [], { period: "all", excludedProfiles: ["b"], excludedWorlds: ["a/Test"] }, NOW);
  assert.equal(summary.playTimeMs, 2 * HOUR);
  assert.deepEqual(summary.worlds, { mined: 5, jumps: 10, mobKills: 2, deaths: 1, topBlock: "minecraft:stone" });
});

test("a deleted profile keeps the name it had when it was played", () => {
  const { profiles } = summarize({ sessions: [session("gone", new Date(2026, 11, 23, 10), 1)], worlds: [] }, [], ALL, NOW);
  assert.equal(profiles[0].label, "Profile gone");
});

test("block ids read like names", () => {
  assert.equal(blockName("minecraft:deepslate_diamond_ore"), "Deepslate Diamond Ore");
});
