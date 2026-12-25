import { type Rgb, rgb, shade } from "./color.ts";
import { type Pattern, planks, speckle } from "./patterns.ts";

const PANE = rgb("bfe0ea");
const KNOB = rgb("d9b64a");

const surface = (color: Rgb, metallic: boolean) => (metallic ? speckle(color, 0.06) : planks(color));

export function door(color: Rgb, upper: boolean, metallic: boolean): Pattern {
  return (random) => {
    const tile = surface(color, metallic)(random).bevel(0.16, 0.3);
    if (!upper) {
      for (const x of [3, 9]) tile.rect(x, 2, 4, 11, shade(color, -0.2)).rect(x, 12, 4, 1, shade(color, 0.14)).rect(x + 1, 3, 2, 8, shade(color, -0.06));
      return tile.rect(13, 1, 2, 2, KNOB);
    }
    for (const x of [3, 9]) for (const y of [3, 8]) tile.rect(x, y, 4, 4, PANE).rect(x, y, 4, 1, shade(color, -0.35)).set(x + 1, y + 2, [255, 255, 255]);
    return tile;
  };
}

export function trapdoor(color: Rgb, metallic: boolean): Pattern {
  return (random) => {
    const tile = surface(color, metallic)(random).bevel(0.16, 0.28);
    for (const x of [3, 9]) for (const y of [3, 9]) tile.rect(x, y, 4, 4, shade(color, -0.5)).rect(x, y + 3, 4, 1, shade(color, -0.3));
    return tile;
  };
}

export function chestFront(color: Rgb, latch = KNOB): Pattern {
  return (random) =>
    planks(color)(random)
      .bevel(0.1, 0.32)
      .rect(0, 5, 16, 1, shade(color, -0.5))
      .rect(7, 4, 2, 4, latch)
      .rect(7, 7, 2, 1, shade(latch, -0.4));
}

export function drawers(color: Rgb, rows: number): Pattern {
  return (random) => {
    const tile = planks(color)(random).bevel(0.14, 0.28);
    const height = Math.floor(12 / rows);
    for (let row = 0; row < rows; row++) {
      tile.rect(2, 2 + row * height, 12, height - 1, shade(color, 0.12)).rect(2, 1 + (row + 1) * height, 12, 1, shade(color, -0.4));
      tile.rect(7, 2 + row * height + Math.floor((height - 1) / 2), 2, 1, KNOB);
    }
    return tile;
  };
}

export function books(frame: Rgb): Pattern {
  const spines = ["a8322f", "2f5da8", "3a8a4b", "d3a13a", "7a3f96", "cf6b2f", "e4ddc8", "2d8f93"].map(rgb);
  return (random) => {
    const tile = planks(frame)(random);
    for (const top of [2, 9]) {
      tile.rect(1, top, 14, 5, shade(frame, -0.6));
      for (let x = 1; x < 15; ) {
        const [width, height] = [1 + Math.floor(random() * 2), 4 + Math.floor(random() * 2)];
        const spine = spines[Math.floor(random() * spines.length)];
        tile.rect(x, top + 5 - height, Math.min(width, 15 - x), height, spine).set(x, top + 6 - height, shade(spine, 0.4));
        x += width + (random() < 0.15 ? 1 : 0);
      }
    }
    return tile;
  };
}

export function machine(body: Rgb, mouth: Rgb): Pattern {
  return (random) =>
    speckle(body, 0.09)(random)
      .bevel(0.16, 0.24)
      .rect(3, 8, 10, 6, shade(body, -0.6))
      .rect(4, 10, 8, 4, mouth)
      .rect(5, 12, 6, 2, shade(mouth, 0.4))
      .rect(3, 3, 10, 1, shade(body, -0.35));
}
