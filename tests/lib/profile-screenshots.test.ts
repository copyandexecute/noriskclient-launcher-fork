import { test } from "node:test";
import assert from "node:assert/strict";
import { screenshotProfiles, withProfiles } from "../../src/utils/profile-screenshots.ts";

const survival = { id: "1", name: "Survival" };
const bedwars = { id: "2", name: "Bedwars" };
const shot = (path: string) => ({ filename: path, path, modified: null });

test("a screenshot of a shared folder appears once and belongs to every profile using it", () => {
  const screenshots = withProfiles([
    { profiles: [survival, bedwars], screenshots: [shot("shared.png")] },
    { profiles: [survival], screenshots: [shot("own.png")] },
  ]);

  assert.deepEqual(screenshots.map(({ path }) => path), ["shared.png", "own.png"]);
  assert.deepEqual(screenshots[0].profiles, [survival, bedwars]);
  assert.deepEqual(screenshotProfiles(screenshots), [bedwars, survival]);
});
