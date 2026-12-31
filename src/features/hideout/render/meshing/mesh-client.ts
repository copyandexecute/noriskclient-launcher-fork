import type { MeshAnswer, MeshRequest } from "./messages.ts";

type Listener = (answer: MeshAnswer) => void;
type OpenRequest = Extract<MeshRequest, { type: "open" }>;

const listeners = new Map<number, Listener>();
const waiting: OpenRequest[] = [];
let worker: Worker | null = null;
let busyWith: number | null = null;
let nextWorld = 1;

function running(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./mesh-worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }: MessageEvent<MeshAnswer>) => {
    listeners.get(data.world)?.(data);
    if (data.type === "ready") finishOpen();
  };
  worker.onerror = finishOpen;
  return worker;
}

function finishOpen(): void {
  busyWith = null;
  openNext();
}

function openNext(): void {
  const request = busyWith === null ? waiting.shift() : undefined;
  if (!request) return;
  busyWith = request.world;
  running().postMessage(request, [request.cells.buffer]);
}

export function openMesh(request: Omit<OpenRequest, "type" | "world">, listener: Listener): number {
  const world = nextWorld++;
  listeners.set(world, listener);
  waiting.push({ type: "open", world, ...request });
  openNext();
  return world;
}

export function closeMesh(world: number): void {
  listeners.delete(world);
  const at = waiting.findIndex((request) => request.world === world);
  if (at >= 0) waiting.splice(at, 1);
  else running().postMessage({ type: "close", world } satisfies MeshRequest);
}

export function updateMesh(request: Extract<MeshRequest, { type: "change" | "pieces" }>): void {
  const queued = waiting.find(({ world }) => world === request.world);
  if (!queued) {
    running().postMessage(request);
    return;
  }
  if (request.type === "pieces") {
    queued.pieces = request.pieces;
    return;
  }
  queued.models.push(...request.models);
  for (const [cell, model] of request.changes) queued.cells[cell] = model;
}
