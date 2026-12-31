import { type Rgb, rgb, shade } from "./color.ts";
import type { Pattern } from "./patterns.ts";
import { TILE, Tile } from "./tile.ts";

const STEM = rgb("4f8a34");

export function flower(petals: Rgb, heart = rgb("f5d24a"), stem = STEM): Pattern {
  return () =>
    new Tile().draw(
      ["..ppp..", ".pPpPp.", "ppchcpp", ".pPcPp.", "..ppp..", "...s...", "...s.l.", ".l.sll.", ".llsl..", "..lss..", "...s..."],
      { p: petals, P: shade(petals, 0.25), c: heart, h: shade(heart, 0.3), s: stem, l: shade(stem, 0.12) },
      4,
      5,
    );
}

export function tulip(petals: Rgb): Pattern {
  return () =>
    new Tile().draw(
      ["p.p.p", "pPpPp", "pPPPp", ".ppp.", "..s..", "l.s..", "ls.sl", ".lsl.", "..s..", "..s.."],
      { p: petals, P: shade(petals, 0.22), s: STEM, l: shade(STEM, 0.15) },
      5,
      6,
    );
}

export function bells(petals: Rgb): Pattern {
  return (random) => {
    const tile = new Tile();
    for (const x of [4, 7, 10]) {
      const height = 6 + Math.floor(random() * 5);
      tile.rect(x + 1, TILE - height, 1, height, STEM);
      for (let y = TILE - height; y < TILE - 3; y += 3) tile.rect(x + (y % 2), y, 2, 2, shade(petals, random() * 0.25));
    }
    return tile;
  };
}

export function tufts(color: Rgb, height: number, count = 11): Pattern {
  return (random) => {
    const tile = new Tile();
    for (let blade = 0; blade < count; blade++) {
      let x = 1 + Math.floor(random() * 14);
      const length = Math.max(3, Math.round(height * (0.55 + random() * 0.45)));
      const lean = random() - 0.5;
      for (let step = 0; step < length; step++) {
        tile.set(Math.round(x), TILE - 1 - step, shade(color, -0.24 + (step / length) * 0.42));
        x += lean * (step / length);
      }
    }
    return tile;
  };
}

export function bushy(color: Rgb, dots?: Rgb): Pattern {
  return (random) => {
    const tile = new Tile().rect(7, 9, 2, 7, rgb("5b4630"));
    for (let i = 0; i < 95; i++) {
      const [angle, distance] = [random() * Math.PI * 2, Math.sqrt(random()) * 6.2];
      const [x, y] = [Math.round(7.5 + Math.cos(angle) * distance), Math.round(7 + Math.sin(angle) * distance * 0.9)];
      tile.set(x, y, shade(color, random() * 0.4 - 0.22));
    }
    if (dots) for (let i = 0; i < 6; i++) tile.rect(3 + Math.floor(random() * 9), 2 + Math.floor(random() * 9), 2, 2, shade(dots, random() * 0.2));
    return tile;
  };
}

export function mushroom(cap: Rgb, spots?: Rgb): Pattern {
  return () =>
    new Tile().draw(
      [".cccc.", "cCsCcc", "ccCCsc", "ccuucc", "..tt..", "..tt..", "..tT.."],
      { c: cap, C: shade(cap, 0.18), s: spots ?? cap, u: shade(cap, -0.35), t: rgb("e3d9c6"), T: rgb("bfb39c") },
      5,
      9,
    );
}

export function stalks(color: Rgb, knots = true): Pattern {
  return (random) => {
    const tile = new Tile();
    for (const x of [2, 7, 12]) {
      const offset = Math.floor(random() * 4);
      for (let y = 0; y < TILE; y++) {
        const knot = knots && (y + offset) % 5 === 0;
        tile.set(x, y, shade(color, knot ? -0.3 : 0.18));
        tile.set(x + 1, y, shade(color, knot ? -0.4 : -0.08));
      }
    }
    return tile;
  };
}

export function hanging(color: Rgb, dots?: Rgb): Pattern {
  return (random) => {
    const tile = new Tile();
    for (let strand = 0; strand < 9; strand++) {
      const x = 1 + Math.floor(random() * 14);
      const length = 8 + Math.floor(random() * 9);
      for (let y = 0; y < length; y++) {
        tile.set(x, y, shade(color, random() * 0.36 - 0.2));
        if (y % 3 === strand % 3) tile.set(x + (strand % 2 ? 1 : -1), y, shade(color, 0.12));
      }
    }
    if (dots) for (let i = 0; i < 5; i++) tile.rect(2 + Math.floor(random() * 12), 4 + Math.floor(random() * 10), 2, 2, dots);
    return tile;
  };
}

export function scattered(color: Rgb, count: number, heart?: Rgb): Pattern {
  return (random) => {
    const tile = new Tile();
    for (let i = 0; i < count; i++) {
      const [x, y] = [1 + Math.floor(random() * 13), 1 + Math.floor(random() * 13)];
      tile.rect(x, y, 2, 2, shade(color, random() * 0.3 - 0.1));
      if (heart) tile.set(x, y, heart);
    }
    return tile;
  };
}

export function lilyPad(color: Rgb): Pattern {
  return () =>
    new Tile().fill((x, y) => {
      const [dx, dy] = [x - 7.5, y - 7.5];
      const distance = Math.hypot(dx, dy);
      if (distance > 7 || (dx > 0 && Math.abs(dy) < dx * 0.35)) return null;
      return shade(color, distance > 6 ? -0.2 : (x + y) % 4 === 0 ? 0.14 : 0);
    });
}

export function web(): Pattern {
  return () =>
    new Tile().fill((x, y) => {
      const [dx, dy] = [Math.abs(x - 7.5), Math.abs(y - 7.5)];
      const spoke = Math.abs(dx - dy) < 0.6 || dx < 0.6 || dy < 0.6;
      return spoke || Math.round(dx + dy) % 5 === 0 ? rgb("e6e9ec") : null;
    });
}

export function rails(metal: Rgb, wood: Rgb, middle?: Rgb): Pattern {
  return () => {
    const tile = new Tile();
    for (let y = 1; y < TILE; y += 4) tile.rect(1, y, 14, 2, shade(wood, y % 8 === 1 ? 0 : -0.12));
    if (middle) tile.rect(7, 0, 2, TILE, middle);
    for (const x of [2, 12]) tile.rect(x, 0, 1, TILE, shade(metal, 0.3)).rect(x + 1, 0, 1, TILE, shade(metal, -0.25));
    return tile;
  };
}

export function ladder(color: Rgb): Pattern {
  return () => {
    const tile = new Tile();
    for (let y = 1; y < TILE; y += 4) tile.rect(1, y, 14, 1, shade(color, 0.16)).rect(1, y + 1, 14, 1, shade(color, -0.24));
    for (const x of [2, 12]) tile.rect(x, 0, 1, TILE, shade(color, 0.08)).rect(x + 1, 0, 1, TILE, shade(color, -0.18));
    return tile;
  };
}

export function bars(color: Rgb): Pattern {
  return () => {
    const tile = new Tile();
    for (const x of [1, 5, 9, 13]) tile.rect(x, 0, 1, TILE, shade(color, 0.12)).rect(x + 1, 0, 1, TILE, shade(color, -0.3));
    for (const y of [2, 12]) tile.rect(0, y, TILE, 1, shade(color, 0.06)).rect(0, y + 1, TILE, 1, shade(color, -0.25));
    return tile;
  };
}

export function flames(core: Rgb, edge: Rgb): Pattern {
  return (random) => {
    const tile = new Tile();
    for (let x = 1; x < 15; x++) {
      const height = 5 + Math.round((1 - Math.abs(x - 7.5) / 8) * 7 + random() * 3);
      for (let y = 0; y < height; y++) tile.set(x, 15 - y, y < height * 0.45 ? shade(core, 0.3) : y < height * 0.75 ? core : edge);
    }
    return tile;
  };
}

export function crystals(color: Rgb, height: number): Pattern {
  return () => {
    const tile = new Tile();
    [[3, 0.6], [6, 1], [9, 0.8], [12, 0.5]].forEach(([x, share]) => {
      const length = Math.round(height * share);
      tile.rect(x - 1, TILE - length + 1, 1, length - 1, shade(color, -0.2));
      tile.rect(x, TILE - length, 1, length, shade(color, 0.35)).rect(x + 1, TILE - length + 2, 1, length - 2, color);
    });
    return tile;
  };
}

export function spike(color: Rgb): Pattern {
  return () =>
    new Tile().fill((x, y) => {
      const width = 1 + (y / TILE) * 4;
      return Math.abs(x - 7.5) < width ? shade(color, x < 7 ? 0.12 : -0.16) : null;
    });
}
