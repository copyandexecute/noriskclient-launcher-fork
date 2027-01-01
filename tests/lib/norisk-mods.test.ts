import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { defaultDescriptionKey, defaultNoriskModIcon, noriskModDetails } from "../../src/lib/norisk-mods.ts";

const require = createRequire(import.meta.url);

const friendsJar = {
  name: "NRC Friends 2",
  icon: "data:image/png;base64,AAAA",
  description: "Friends list.",
  translations: { en_us: "Friends list.", de_de: "Freundesliste." },
};

test("every default icon exists and other mods get none", () => {
  for (const id of ["nrc-client", "nrc-friends", "nrc-voicechat", "nrc-mini", "nrc-brand-new"]) {
    const icon = defaultNoriskModIcon(id);
    assert.ok(icon && existsSync(new URL(`../../public${icon}`, import.meta.url)), id);
  }
  assert.notEqual(defaultNoriskModIcon("nrc-friends"), defaultNoriskModIcon("nrc-voicechat"));
  assert.equal(defaultNoriskModIcon("sodium"), null);
  assert.equal(noriskModDetails("sodium", friendsJar, "en", ""), null);
});

test("every launcher language has the default descriptions", () => {
  for (const language of ["en", "de", "pl", "fr", "it", "tr", "pt", "es", "ru", "hi"]) {
    const texts = require(`../../src/i18n/translations/${language}.json`);
    for (const id of ["nrc-client", "nrc-abstraction", "nrc-owolib", "nrc-standalone"]) {
      assert.ok(texts[defaultDescriptionKey(id)], `${language} ${id}`);
    }
  }
});

test("the jar wins over the defaults, in the language of the launcher", () => {
  assert.deepEqual(noriskModDetails("nrc-friends", friendsJar, "de", "Standard"), {
    name: "NRC Friends 2",
    icon: friendsJar.icon,
    description: "Freundesliste.",
  });
  assert.equal(noriskModDetails("nrc-friends", friendsJar, "fr", "Standard")?.description, "Friends list.");
});

test("a missing or old jar of a known mod shows the defaults", () => {
  const defaults = { name: "NRC Friends", icon: "/icons/norisk-mods/nrcfriends.png", description: "Standard" };
  const oldJar = { name: "Old name", icon: "data:image/png;base64,OLD", description: "Friends module for NoRisk Client", translations: {} };
  assert.deepEqual(noriskModDetails("nrc-friends", null, "de", "Standard"), defaults);
  assert.deepEqual(noriskModDetails("nrc-friends", oldJar, "de", "Standard"), defaults);
});

test("the libraries have their proper default names", () => {
  assert.equal(noriskModDetails("nrc-abstraction", null, "de", "Standard")?.name, "NRC Core Library");
  assert.equal(noriskModDetails("nrc-mixin-bootstrap", null, "de", "")?.name, "NRC Mixin Bootstrap");
  assert.equal(noriskModDetails("nrc-owolib", null, "de", "Standard")?.name, "NRC UI Library");
});

test("an unknown mod is described by its jar alone", () => {
  const jar = { name: "NRC Brand New", icon: "data:image/png;base64,NEW", description: "Something new.", translations: {} };
  assert.deepEqual(noriskModDetails("nrc-brand-new", jar, "de", ""), { name: jar.name, icon: jar.icon, description: "Something new." });
  assert.deepEqual(noriskModDetails("nrc-brand-new", null, "de", ""), { name: "NRC Brand New", icon: "/nrc-mod.png", description: null });
});
