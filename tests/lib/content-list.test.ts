import { test } from "node:test";
import assert from "node:assert/strict";
import { formatContentList } from "../../src/lib/content-list.ts";

const entries = [
  { name: "Sodium", file: "sodium-0.8.jar", modrinthId: "AANobbMI" },
  { name: "Create [Fork]", file: "create.jar", curseforgeId: "328085" },
  { name: "My Mod", file: "my-mod.jar" },
];

test("lists names and file names one per line", () => {
  assert.equal(formatContentList(entries, "names"), "Sodium\nCreate [Fork]\nMy Mod");
  assert.equal(formatContentList(entries, "files"), "sodium-0.8.jar\ncreate.jar\nmy-mod.jar");
});

test("lists project links and keeps the name of content without a project", () => {
  assert.equal(
    formatContentList(entries, "links"),
    "https://modrinth.com/project/AANobbMI\nhttps://www.curseforge.com/projects/328085\nMy Mod",
  );
});

test("writes Markdown links and escapes brackets in names", () => {
  assert.equal(
    formatContentList(entries, "markdown"),
    "- [Sodium](https://modrinth.com/project/AANobbMI)\n- [Create \\[Fork\\]](https://www.curseforge.com/projects/328085)\n- My Mod",
  );
});
