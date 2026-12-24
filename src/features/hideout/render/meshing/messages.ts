import type { CompiledModel, PlacedModel } from "./compiled.ts";
import type { Island } from "./island.ts";
import type { MeshResult } from "./mesher.ts";

export type MeshRequest =
  | {
      type: "open";
      world: number;
      size: number;
      height: number;
      cells: Uint16Array;
      models: CompiledModel[];
      pieces: PlacedModel[];
      island: Island | null;
      near: [number, number];
    }
  | { type: "change"; world: number; models: CompiledModel[]; changes: [number, number][] }
  | { type: "pieces"; world: number; pieces: PlacedModel[] }
  | { type: "close"; world: number };

export type MeshAnswer =
  | { type: "mesh"; world: number; section: string; result: MeshResult }
  | { type: "light"; world: number; sky: Uint8Array; block: Uint8Array }
  | { type: "ready"; world: number };
