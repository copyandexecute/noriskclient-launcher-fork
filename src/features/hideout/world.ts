import type { BlockState, Piece, Sign, Vec3 } from "./protocol";

const AIR: BlockState = { state: "air", collides: false, full: false, fluid: false, light: 0 };

interface SnapshotHeader {
  id: string;
  name: string;
  theme: string;
  version: number;
  size: number;
  height: number;
  time: number;
  spawn: { at: Vec3; yaw: number };
  palette: BlockState[];
  furniture: Piece[];
  signs: Sign[];
}

export class HideoutWorld {
  readonly id: string;
  readonly name: string;
  readonly theme: string;
  readonly version: number;
  readonly size: number;
  readonly height: number;
  readonly spawn: { at: Vec3; yaw: number };
  readonly palette: BlockState[];
  readonly cells: Uint16Array;
  readonly furniture = new Map<number, Piece>();
  readonly signs = new Map<number, Sign>();
  time: number;
  private readonly paletteIndex = new Map<string, number>();

  constructor(header: SnapshotHeader, cells: Uint16Array) {
    this.id = header.id;
    this.name = header.name;
    this.theme = header.theme;
    this.version = header.version;
    this.size = header.size;
    this.height = header.height;
    this.spawn = header.spawn;
    this.time = header.time;
    this.palette = header.palette;
    this.cells = cells;
    this.palette.forEach((block, index) => this.paletteIndex.set(block.state, index));
    header.furniture.forEach((piece) => this.furniture.set(piece.key, piece));
    header.signs.forEach((sign) => this.setSign(sign));
  }

  inside(x: number, y: number, z: number): boolean {
    return x >= 0 && z >= 0 && y >= 0 && x < this.size && z < this.size && y < this.height;
  }

  index(x: number, y: number, z: number): number {
    return (y * this.size + z) * this.size + x;
  }

  get(x: number, y: number, z: number): BlockState {
    return this.inside(x, y, z) ? this.palette[this.cells[this.index(x, y, z)]] : AIR;
  }

  set(x: number, y: number, z: number, block: BlockState): void {
    if (!this.inside(x, y, z)) return;
    let index = this.paletteIndex.get(block.state);
    if (index === undefined) {
      index = this.palette.push(block) - 1;
      this.paletteIndex.set(block.state, index);
    }
    const cell = this.index(x, y, z);
    this.cells[cell] = index;
    if (!block.state.includes("sign")) this.signs.delete(cell);
  }

  setSign(sign: Sign): void {
    this.signs.set(this.index(...sign.at), sign);
  }
}

export async function readSnapshot(data: BlobPart): Promise<HideoutWorld> {
  const plain = new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"));
  return parseSnapshot(new Uint8Array(await new Response(plain).arrayBuffer()));
}

export function parseSnapshot(bytes: Uint8Array): HideoutWorld {
  const headerLength = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
  let at = 4 + headerLength;
  const header: SnapshotHeader = JSON.parse(new TextDecoder().decode(bytes.subarray(4, at)));
  const varint = () => {
    let value = 0;
    for (let shift = 0; ; shift += 7) {
      const byte = bytes[at++];
      value |= (byte & 0x7f) << shift;
      if (byte < 0x80) return value;
    }
  };
  const cells = new Uint16Array(header.size * header.size * header.height);
  let cell = 0;
  while (at < bytes.length) {
    const block = varint();
    const end = cell + varint();
    cells.fill(block, cell, end);
    cell = end;
  }
  if (cell !== cells.length) throw new Error(`snapshot has ${cell} of ${cells.length} cells`);
  return new HideoutWorld(header, cells);
}
