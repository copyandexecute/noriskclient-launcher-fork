import { mix, type Rgb, rgb, shade } from "./color.ts";
import { noise, type Random, steps, TILE, Tile } from "./tile.ts";

export type Pattern = (random: Random) => Tile;

export function speckle(color: Rgb, contrast = 0.12, grain = 0.5): Pattern {
  return (random) => {
    const [clumps, fine] = [noise(random, 5), noise(random, 16)];
    return new Tile().fill((x, y) =>
      shade(color, steps(clumps(x, y) * (1 - grain) + fine(x, y) * grain, 3) * contrast),
    );
  };
}

export function flat(color: Rgb): Pattern {
  return speckle(color, 0.035, 0.7);
}

export function smears(color: Rgb, contrast = 0.13): Pattern {
  return (random) => {
    const tile = new Tile().fill(() => color);
    for (let i = 0; i < 22; i++) {
      const [x, y, length] = [Math.floor(random() * TILE), Math.floor(random() * TILE), 2 + Math.floor(random() * 5)];
      const tone = (random() < 0.55 ? -1 : 1) * contrast * (0.5 + random() * 0.5);
      for (let dx = 0; dx < length; dx++) tile.set((x + dx) % TILE, y, shade(color, tone));
    }
    return tile;
  };
}

export function planks(color: Rgb): Pattern {
  return (random) => {
    const tile = new Tile();
    for (let board = 0; board < 4; board++) {
      const tone = (random() - 0.5) * 0.1;
      const joint = (board * 7 + Math.floor(random() * 4) + 3) % TILE;
      const grain = Array.from({ length: 3 }, () => ({ from: Math.floor(random() * 12), length: 4 + random() * 8, light: random() < 0.4 }));
      for (let row = 0; row < 4; row++) {
        for (let x = 0; x < TILE; x++) {
          const streak = grain[row];
          const inStreak = streak && x >= streak.from && x < streak.from + streak.length;
          const amount = row === 3 ? -0.34 : row === 0 ? tone + 0.1 : tone + (inStreak ? (streak.light ? 0.07 : -0.11) : 0);
          tile.set(x, board * 4 + row, shade(color, x === joint && row < 3 ? -0.3 : amount));
        }
      }
    }
    return tile;
  };
}

export function bark(color: Rgb): Pattern {
  return (random) => {
    const tones = Array.from({ length: TILE }, (_, x) => (x % 3 === 0 ? -0.22 : random() * 0.18 - 0.05));
    const breaks = noise(random, 8);
    return new Tile().fill((x, y) => shade(color, tones[x] + steps(breaks(x, y * 0.5), 2) * 0.12));
  };
}

export function birchBark(color: Rgb): Pattern {
  return (random) => {
    const tile = speckle(color, 0.06)(random);
    for (let i = 0; i < 9; i++) {
      const [x, y, length] = [Math.floor(random() * 14), Math.floor(random() * 16), 2 + Math.floor(random() * 4)];
      tile.rect(x, y, length, 1, rgb("3d3a36"));
      if (random() < 0.4) tile.rect(x + 1, y + 1, Math.max(1, length - 2), 1, rgb("6f6b64"));
    }
    return tile;
  };
}

export function strippedWood(color: Rgb): Pattern {
  return (random) => {
    const tones = Array.from({ length: TILE }, () => (random() - 0.5) * 0.18);
    const knots = noise(random, 4);
    return new Tile().fill((x, y) => shade(color, tones[x] + (knots(x, y) > 0.6 ? -0.08 : 0)));
  };
}

export function rings(inner: Rgb, outer: Rgb): Pattern {
  return (random) => {
    const wobble = noise(random, 6);
    return new Tile().fill((x, y) => {
      const distance = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      if (distance > 7) return shade(outer, wobble(x, y) * 0.15);
      const ring = Math.floor(distance + wobble(x, y) * 0.35) % 2 === 0;
      return shade(inner, ring ? 0.06 : -0.13);
    });
  };
}

export function bricks(color: Rgb, width: number, height: number, mortar = shade(color, -0.42)): Pattern {
  return (random) => {
    const tones = Array.from({ length: 64 }, () => (random() - 0.5) * 0.2);
    const fine = noise(random, 16);
    return new Tile().fill((x, y) => {
      const course = Math.floor(y / height);
      const shifted = (x + (course % 2) * Math.floor(width / 2)) % TILE;
      const [inX, inY] = [shifted % width, y % height];
      if (inX === width - 1 || inY === height - 1) return mortar;
      const edge = inY === 0 ? 0.13 : inY === height - 2 ? -0.1 : 0;
      return shade(color, tones[(course * 5 + Math.floor(shifted / width)) % 64] + edge + fine(x, y) * 0.05);
    });
  };
}

export function cobbles(color: Rgb, gap = -0.4): Pattern {
  return (random) => {
    const stones = Array.from({ length: 13 }, () => ({ x: random() * TILE, y: random() * TILE, tone: (random() - 0.5) * 0.28 }));
    const wrapped = (distance: number) => Math.min(Math.abs(distance), TILE - Math.abs(distance));
    return new Tile().fill((x, y) => {
      const near = stones
        .map((stone) => ({ stone, distance: Math.hypot(wrapped(x - stone.x), wrapped(y - stone.y)) }))
        .sort((a, b) => a.distance - b.distance);
      if (near[1].distance - near[0].distance < 0.95) return shade(color, gap);
      const lit = y < near[0].stone.y ? 0.08 : -0.05;
      return shade(color, near[0].stone.tone + lit);
    });
  };
}

export function polished(color: Rgb, contrast = 0.07): Pattern {
  return (random) => speckle(color, contrast)(random).bevel(0.14, 0.2);
}

export function chiseled(color: Rgb): Pattern {
  return (random) => {
    const tile = polished(color)(random).bevel(-0.22, -0.12, 3);
    return tile.bevel(0.1, 0.24, 5).rect(7, 7, 2, 2, shade(color, -0.3));
  };
}

export function cut(color: Rgb): Pattern {
  return (random) => {
    const tile = speckle(color, 0.05)(random).bevel(0.16, 0.2);
    for (let x = 1; x < 15; x++) tile.shadeAt(x, 7, -0.18);
    for (let x = 1; x < 15; x++) tile.shadeAt(x, 8, 0.12);
    return tile;
  };
}

export function layered(color: Rgb): Pattern {
  return (random) => {
    const tones = Array.from({ length: TILE }, (_, y) => (y < 3 ? 0.1 : y === 3 || y === 9 ? -0.18 : (random() - 0.5) * 0.12));
    const fine = noise(random, 16);
    return new Tile().fill((x, y) => shade(color, tones[y] + fine(x, y) * 0.05));
  };
}

export function sprinkled(base: Pattern, color: Rgb, clusters: number, size = 3): Pattern {
  return (random) => {
    const tile = base(random);
    for (let i = 0; i < clusters; i++) {
      const [left, top] = [1 + Math.floor(random() * 11), 1 + Math.floor(random() * 11)];
      for (let dot = 0; dot < size + 2; dot++) {
        const [x, y] = [left + Math.floor(random() * size), top + Math.floor(random() * size)];
        tile.set(x, y + 1, shade(color, -0.45));
        tile.set(x, y, shade(color, random() * 0.35 - 0.1));
      }
    }
    return tile;
  };
}

export function overgrown(base: Pattern, moss: Rgb): Pattern {
  return (random) => {
    const tile = base(random);
    const [patches, tones] = [noise(random, 5), noise(random, 16)];
    return tile.fill((x, y) => (patches(x, y) > 0.25 ? shade(moss, tones(x, y) * 0.16) : null));
  };
}

export function cracked(base: Pattern, color: Rgb): Pattern {
  return (random) => {
    const tile = base(random);
    for (let crack = 0; crack < 3; crack++) {
      let [x, y] = [Math.floor(random() * TILE), Math.floor(random() * TILE)];
      for (let step = 0; step < 7; step++) {
        tile.set(x, y, shade(color, -0.5));
        x += random() < 0.6 ? 1 : 0;
        y += random() < 0.6 ? 1 : 0;
      }
    }
    return tile;
  };
}

export function weave(color: Rgb): Pattern {
  return (random) => {
    const [soft, fine] = [noise(random, 4), noise(random, 16)];
    return new Tile().fill((x, y) => shade(color, soft(x, y) * 0.05 + ((x + y) % 2 ? 0.045 : -0.045) + fine(x, y) * 0.05));
  };
}

export function metal(color: Rgb): Pattern {
  return (random) => {
    const fine = noise(random, 8);
    return new Tile()
      .fill((x, y) => shade(color, ((x + y) % 11 < 3 ? 0.14 : 0) + fine(x, y) * 0.04))
      .bevel(0.32, 0.24);
  };
}

export function ribbed(color: Rgb): Pattern {
  return (random) => {
    const fine = noise(random, 16);
    return new Tile().fill((x, y) => shade(color, (y % 4 === 3 ? -0.25 : y % 4 === 0 ? 0.16 : 0) + fine(x, y) * 0.04));
  };
}

export function glazed(color: Rgb, accent: Rgb, seed: number): Pattern {
  return () =>
    new Tile().fill((x, y) => {
      const [dx, dy] = [Math.min(x, 15 - x), Math.min(y, 15 - y)];
      const ring = (dx * (1 + (seed % 3)) + dy * (1 + ((seed >> 2) % 3))) % 7;
      if (dx === dy || ring === 2) return shade(accent, 0.1);
      if (ring === 5) return shade(color, 0.3);
      return shade(color, ring % 2 ? -0.08 : 0.04);
    });
}

export function glass(color: Rgb, alpha: number): Pattern {
  return () => {
    const tile = new Tile();
    if (alpha) tile.fill(() => color, alpha);
    const [frame, shine] = [alpha ? shade(color, -0.12) : shade(color, 0.1), shade(color, 0.65)];
    for (let i = 0; i < TILE; i++) {
      for (const [x, y] of [[i, 0], [i, 15], [0, i], [15, i]]) tile.set(x, y, frame, alpha ? 215 : 255);
    }
    for (let i = 0; i < 4; i++) tile.set(3 + i, 6 - i, shine, alpha ? 220 : 255);
    for (let i = 0; i < 2; i++) tile.set(11 + i, 12 - i, shine, alpha ? 220 : 255);
    return tile;
  };
}

export function leaves(color: Rgb, dots?: Rgb): Pattern {
  return (random) => {
    const [clumps, fine] = [noise(random, 8), noise(random, 16)];
    const tile = new Tile().fill((x, y) => {
      const value = clumps(x, y) * 0.6 + fine(x, y) * 0.5;
      return value < -0.52 ? null : shade(color, steps(value, 3) * 0.28 - 0.04);
    });
    if (dots) for (let i = 0; i < 9; i++) tile.rect(Math.floor(random() * 15), Math.floor(random() * 15), 2, 1 + Math.floor(random() * 2), shade(dots, random() * 0.3));
    return tile;
  };
}

export function lamp(color: Rgb, frame = shade(color, -0.35)): Pattern {
  return (random) => {
    const cells = noise(random, 6);
    return new Tile()
      .fill((x, y) => mix(frame, shade(color, 0.45), Math.max(0, Math.min(1, 0.72 + steps(cells(x, y), 3) * 0.4))))
      .bevel(0.1, 0.18);
  };
}

export function framed(inside: Pattern, frame: Rgb, border = 2): Pattern {
  return (random) => {
    const tile = inside(random);
    const inner = (at: number) => at >= border && at < TILE - border;
    tile.fill((x, y) => (inner(x) && inner(y) ? null : shade(frame, ((x + y) % 3) * 0.04)));
    tile.bevel(0.14, 0.2);
    return tile.bevel(-0.25, -0.1, border);
  };
}

export function sideWithTop(side: Pattern, top: Rgb, depth = 4): Pattern {
  return (random) => {
    const tile = side(random);
    const edge = Array.from({ length: TILE }, () => depth - 1 + Math.floor(random() * 3) - 1);
    const fine = noise(random, 16);
    return tile.fill((x, y) => (y <= edge[x] ? shade(top, fine(x, y) * 0.12 - (y === edge[x] ? 0.22 : 0)) : null));
  };
}
