import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeDesign, encodeDesign, type LauncherDesign } from "../../src/lib/design-code.ts";

const EFFECTS = ["retro-grid", "matrix-rain"];
const FONTS = ["minecraft", "mono"];
const read = (code: string) => decodeDesign(code, EFFECTS, FONTS);

const design: LauncherDesign = { accent: "#10b981", borderRadius: 8, effect: "matrix-rain", font: "mono" };

test("a design survives being copied and pasted", () => {
  assert.equal(encodeDesign(design), "NRC-DESIGN-1:10B981:8:matrix-rain:mono");
  assert.deepEqual(read(` ${encodeDesign(design)}\n`), design);
});

test("a design with a font of its own leaves the font of the other player alone", () => {
  const code = encodeDesign({ ...design, font: null });
  assert.deepEqual(read(code), { ...design, font: null });
});

test("codes that are broken, from a newer version or name unknown parts are refused", () => {
  const refused = [
    "",
    "hello",
    "NRC-DESIGN-1:10B981:8:matrix-rain",
    "NRC-DESIGN-2:10B981:8:matrix-rain:mono",
    "NRC-DESIGN-1:red:8:matrix-rain:mono",
    "NRC-DESIGN-1:10B981:-8:matrix-rain:mono",
    "NRC-DESIGN-1:10B981:8:unknown:mono",
    "NRC-DESIGN-1:10B981:8:matrix-rain:url(evil)",
    "NRC-DESIGN-1:10B981:8:matrix-rain:mono:more",
  ];
  for (const code of refused) assert.equal(read(code), null, code);
});
