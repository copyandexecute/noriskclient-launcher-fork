import { type Rgb, shade } from "./color.ts";

export const TILE = 16;

export type Random = () => number;
export type Dot = (x: number, y: number) => Rgb | null;

export class Tile {
  readonly pixels = new Uint8Array(TILE * TILE * 4);

  set(x: number, y: number, color: Rgb, alpha = 255): void {
    if (x < 0 || y < 0 || x >= TILE || y >= TILE) return;
    const at = (Math.floor(y) * TILE + Math.floor(x)) * 4;
    for (let i = 0; i < 3; i++) this.pixels[at + i] = Math.max(0, Math.min(255, Math.round(color[i])));
    this.pixels[at + 3] = alpha;
  }

  get(x: number, y: number): Rgb {
    const at = (y * TILE + x) * 4;
    return [this.pixels[at], this.pixels[at + 1], this.pixels[at + 2]];
  }

  fill(dot: Dot, alpha = 255): this {
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const color = dot(x, y);
        if (color) this.set(x, y, color, alpha);
      }
    }
    return this;
  }

  rect(x: number, y: number, width: number, height: number, color: Rgb, alpha = 255): this {
    for (let dy = 0; dy < height; dy++) for (let dx = 0; dx < width; dx++) this.set(x + dx, y + dy, color, alpha);
    return this;
  }

  clear(x: number, y: number, width = 1, height = 1): this {
    return this.rect(x, y, width, height, [0, 0, 0], 0);
  }

  shadeAt(x: number, y: number, amount: number): void {
    if (x < 0 || y < 0 || x >= TILE || y >= TILE) return;
    this.set(x, y, shade(this.get(x, y), amount), this.pixels[(y * TILE + x) * 4 + 3]);
  }

  bevel(light: number, dark: number, inset = 0): this {
    const last = TILE - 1 - inset;
    for (let i = inset; i <= last; i++) {
      this.shadeAt(i, inset, light);
      if (i > inset) this.shadeAt(inset, i, light);
      this.shadeAt(i, last, -dark);
      if (i < last) this.shadeAt(last, i, -dark);
    }
    return this;
  }

  draw(rows: string[], colors: Record<string, Rgb>, left = 0, top = 0): this {
    rows.forEach((row, y) => {
      [...row].forEach((key, x) => {
        if (colors[key]) this.set(left + x, top + y, colors[key]);
      });
    });
    return this;
  }
}

export function noise(random: Random, cells: number): (x: number, y: number) => number {
  const grid = Array.from({ length: cells * cells }, random);
  const at = (x: number, y: number) => grid[(y % cells) * cells + (x % cells)];
  return (x, y) => {
    const [px, py] = [(x * cells) / TILE, (y * cells) / TILE];
    const [left, top] = [Math.floor(px), Math.floor(py)];
    const [dx, dy] = [px - left, py - top];
    const upper = at(left, top) * (1 - dx) + at(left + 1, top) * dx;
    const lower = at(left, top + 1) * (1 - dx) + at(left + 1, top + 1) * dx;
    return (upper * (1 - dy) + lower * dy) * 2 - 1;
  };
}

export const steps = (value: number, count: number): number => Math.round(value * count) / count;
