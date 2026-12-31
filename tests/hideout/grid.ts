import type { BlockState } from "../../src/features/hideout/protocol.ts";

const SEE_THROUGH = /^air|water|lava|ladder|vine|_sign|torch|rug|light/;
const PARTIAL = /slab|stairs|fence|wall|door|carpet|snow|pane|bed|path|barrier/;

export function blockOf(state: string): BlockState {
  const collides = !SEE_THROUGH.test(state);
  return { state, collides, full: collides && !PARTIAL.test(state), fluid: /water|lava/.test(state), light: 0 };
}

const AIR = blockOf("air");

export class TestGrid {
  readonly size = 16;
  readonly height = 32;
  private readonly blocks = new Map<string, BlockState>();

  constructor(floor = "stone") {
    for (let x = 0; x < this.size; x++) for (let z = 0; z < this.size; z++) this.put(x, 0, z, floor);
  }

  put(x: number, y: number, z: number, state: string): this {
    this.blocks.set(`${x},${y},${z}`, blockOf(state));
    return this;
  }

  wall(x: number, state = "stone", height = 3): this {
    for (let z = 0; z < this.size; z++) for (let y = 1; y <= height; y++) this.put(x, y, z, state);
    return this;
  }

  get(x: number, y: number, z: number): BlockState {
    return this.blocks.get(`${x},${y},${z}`) ?? AIR;
  }
}
