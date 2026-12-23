import { test } from "node:test";
import assert from "node:assert/strict";
import { filterItems, NO_FILTERS, parseLinkList, toLinkList, type CollectionItem } from "../../src/lib/collections.ts";

const item = (over: object) =>
  ({
    id: "AANobbMI", source: "Modrinth", projectType: "mod", title: "Sodium", description: "", author: "jellysquid3", iconUrl: null,
    gameVersions: ["26.4.1"], loaders: ["fabric"], categories: ["optimization"], clientSide: "required", serverSide: "unsupported", ...over,
  }) as unknown as CollectionItem;

const sodium = item({});
const jei = item({ id: "238222", source: "CurseForge", title: "JEI", author: "mezz", gameVersions: ["1.21.1"], loaders: ["forge"], serverSide: "optional" });
const items = [sodium, jei];
const titles = (filters: object) => filterItems(items, { ...NO_FILTERS, ...filters }).map((entry) => entry.title);

test("filters narrow a collection and work together", () => {
  assert.deepEqual(titles({}), ["Sodium", "JEI"]);
  assert.deepEqual(titles({ gameVersion: "1.21.1" }), ["JEI"]);
  assert.deepEqual(titles({ environment: "server" }), ["JEI"]);
  assert.deepEqual(titles({ loader: "fabric", source: "CurseForge" }), []);
  assert.deepEqual(titles({ search: "SQUID" }), ["Sodium"]);
});

test("an exported list brings back the same projects", () => {
  const pack = { ...sodium, id: "abc", projectType: "datapack" };
  const list = parseLinkList(toLinkList({ id: "1", name: "Winter pack", items: [...items, pack] }));
  assert.equal(list.name, "Winter pack");
  assert.deepEqual(list.refs.map((ref) => `${ref.source} ${ref.projectType} ${ref.id}`), [
    "Modrinth mod AANobbMI",
    "CurseForge mod 238222",
    "Modrinth datapack abc",
  ]);
});

test("pasted text only yields known links, each once", () => {
  const text = "look: https://modrinth.com/mod/sodium?x=1\nhttps://modrinth.com/mod/sodium\nhttps://evil.example/mod/a\nhello";
  assert.deepEqual(parseLinkList(text), { name: null, refs: [{ source: "Modrinth", projectType: "mod", id: "sodium" }] });
});
