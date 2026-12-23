import { test } from "node:test";
import assert from "node:assert/strict";
import { letterFontFaces } from "../../src/lib/letter-fonts.ts";

const ranges = (letterFonts: { letters: string; family: string }[]) =>
  letterFontFaces(letterFonts).map((face) => face.unicodeRange);

test("a letter gets its font in upper and lower case", () => {
  assert.deepEqual(ranges([{ letters: "a", family: "Georgia" }]), ["U+61, U+41"]);
});

test("a letter never has two fonts, the last choice counts", () => {
  const faces = letterFontFaces([
    { letters: "as", family: "Georgia" },
    { letters: "S", family: "Impact" },
  ]);
  assert.deepEqual(faces.map((face) => face.unicodeRange), ["U+61, U+41", "U+73, U+53"]);
  assert.match(faces[1].source, /Impact/);
});

test("spaces, digits and letters without a capital form work", () => {
  assert.deepEqual(ranges([{ letters: "1 ß", family: "Georgia" }]), ["U+31, U+DF"]);
});

test("rows without a letter or a font are skipped", () => {
  assert.deepEqual(letterFontFaces([{ letters: "", family: "Georgia" }, { letters: "a", family: " " }]), []);
});

test("quotes in a font name cannot leave the name", () => {
  assert.ok(letterFontFaces([{ letters: "a", family: 'x") , url("y' }])[0].source.startsWith('local("x\\") , url(\\"y")'));
});
