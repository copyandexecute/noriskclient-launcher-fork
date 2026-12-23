import { test } from "node:test";
import assert from "node:assert/strict";
import { sortModsByAvailability } from "../../src/lib/mod-version-check.ts";
import type { LocalContentItem } from "../../src/types/profile.ts";

const mod = (filename: string, source: Partial<LocalContentItem> = {}) => ({ filename, ...source }) as LocalContentItem;
const modrinth = (name: string) =>
  mod(`${name}.jar`, { modrinth_info: { project_id: name, version_id: "1", name, version_number: "1" } });
const curseforge = (name: string) =>
  mod(`${name}.jar`, { curseforge_info: { project_id: name, file_id: "1", name, version_number: "1", fingerprint: 7 } });

test("mods are split into available, missing and unknown", () => {
  const mods = [modrinth("Sodium"), modrinth("Iris"), curseforge("JEI"), mod("own.jar")];
  const check = sortModsByAvailability(mods, (item) => item.filename === "Sodium.jar", true);
  assert.deepEqual(check, { available: ["Sodium"], missing: ["Iris"], unknown: ["JEI", "own.jar"] });
});

test("no mod counts as missing when Modrinth did not answer", () => {
  const check = sortModsByAvailability([modrinth("Iris")], () => false, false);
  assert.deepEqual(check, { available: [], missing: [], unknown: ["Iris"] });
});
