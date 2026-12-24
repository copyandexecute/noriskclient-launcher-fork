import assert from "node:assert/strict";
import { test } from "node:test";
import { shownHideouts } from "../../src/features/hideout/browser/listing.ts";
import { Orbit } from "../../src/features/hideout/browser/orbit.ts";
import { LOOK } from "../../src/features/hideout/game/look.ts";
import { betweenViews, eyeOf, gameView, houseView, quarterFacing, smooth } from "../../src/features/hideout/browser/view.ts";

const hideout = (name: string, players: number, version: number) => ({ id: name, name, players, theme: "cave", version });
const HIDEOUTS = [hideout("Nora", 1, 30), hideout("Max", 3, 10), hideout("Finn", 1, 20)];
const names = (search: string, order: "players" | "newest" | "name") => shownHideouts(HIDEOUTS, search, order).map(({ name }) => name);

test("hideouts can be sorted", () => {
  assert.deepEqual(names("", "players"), ["Max", "Finn", "Nora"]);
  assert.deepEqual(names("", "newest"), ["Nora", "Finn", "Max"]);
  assert.deepEqual(names("", "name"), ["Finn", "Max", "Nora"]);
});

test("the search ignores case and spaces around", () => {
  assert.deepEqual(names(" n", "name"), ["Finn", "Nora"]);
  assert.deepEqual(names("paul", "name"), []);
});

const HOUSE = { island: { x: 10, z: 20, radius: 15, floor: 30 }, building: null };

test("flights start and end exactly at their views and turn the short way", () => {
  const from = houseView(HOUSE, 6, 1.5);
  const to = gameView([1, 2, 3], 900, 700);
  assert.deepEqual(betweenViews(from, to, 0), from);
  betweenViews(from, to, 1).target.forEach((part, axis) => assert.ok(Math.abs(part - to.target[axis]) < 1e-9));
  assert.ok(betweenViews(from, to, 0.5).yaw > from.yaw);
  assert.deepEqual([smooth(-1), smooth(0.5), smooth(2)], [0, 0.5, 1]);
});

test("walls change sides only after a clear turn", () => {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  assert.equal(quarterFacing(radians(10), Number.NaN), 45);
  assert.equal(quarterFacing(radians(94), 45), 45);
  assert.equal(quarterFacing(radians(98), 45), 135);
  assert.equal(quarterFacing(radians(-10), 45), -45);
  assert.equal(quarterFacing(radians(-4), 45), 45);
});

test("the flight lands on the camera of the game", () => {
  const view = gameView([1, 2, 3], 900, 700);
  const [x, y, z] = eyeOf(view);
  assert.ok(Math.abs(Math.atan2(x - 1, z - 3) * (180 / Math.PI) - LOOK.yaw) < 1e-6);
  assert.ok(Math.abs(Math.atan2(y - 2 - LOOK.eye, Math.hypot(x - 1, z - 3)) * (180 / Math.PI) - LOOK.pitch) < 1e-6);
  assert.deepEqual([view.height, gameView([1, 2, 3], 390, 844).height], [LOOK.tall, LOOK.tallOnPhone]);
});

test("a house keeps rolling after a drag and comes to rest", () => {
  const orbit = new Orbit(0, false);
  orbit.press(1, 100, 100);
  orbit.drag(1, 60, 100, 0.016);
  orbit.release(1);
  const released = orbit.yaw;
  assert.ok(released > 0);
  assert.equal(orbit.update(0.016), true);
  assert.ok(orbit.yaw > released);
  for (let i = 0; i < 400; i++) orbit.update(0.016);
  assert.equal(orbit.update(0.016), false);
});

test("two fingers zoom instead of turning", () => {
  const orbit = new Orbit(0, false);
  const before = orbit.zoom;
  orbit.press(1, 100, 100);
  orbit.press(2, 200, 100);
  orbit.drag(2, 300, 100, 0.016);
  orbit.update(0.1);
  assert.equal(orbit.yaw, 0);
  assert.ok(orbit.zoom < before);
});
