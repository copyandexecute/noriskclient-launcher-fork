import { MeshedWorld, PIECES } from "./meshed-world.ts";
import type { MeshAnswer, MeshRequest } from "./messages.ts";
import type { MeshResult } from "./mesher.ts";
import type { Buffers } from "./vertex-sink.ts";

const worlds = new Map<number, MeshedWorld>();
const scope = self as unknown as { postMessage(answer: MeshAnswer, transfer: Transferable[]): void };

const memoryOf = (buffers: Buffers | null): Transferable[] => (buffers ? Object.values(buffers).map((array) => array.buffer) : []);

const send = (world: number, section: string, result: MeshResult): void =>
  scope.postMessage({ type: "mesh", world, section, result }, [...memoryOf(result.solid), ...memoryOf(result.translucent)]);

function sendLight(world: number, { light }: MeshedWorld): void {
  const [sky, block] = [light.sky.slice(), light.block.slice()];
  scope.postMessage({ type: "light", world, sky, block }, [sky.buffer, block.buffer]);
}

function handle(request: MeshRequest): void {
  if (request.type === "close") {
    worlds.delete(request.world);
    return;
  }
  if (request.type === "open") {
    const { world, size, height, cells, models, island, pieces, near } = request;
    const meshed = new MeshedWorld({ size, height, cells, models }, island, pieces);
    if (!island) sendLight(world, meshed);
    send(world, PIECES, meshed.meshPieces());
    for (const section of meshed.sections(near)) send(world, section, meshed.mesh(section));
    scope.postMessage({ type: "ready", world }, []);
    if (!island) worlds.set(world, meshed);
    return;
  }
  const meshed = worlds.get(request.world);
  if (!meshed) return;
  if (request.type === "change") {
    for (const section of meshed.change(request.models, request.changes)) send(request.world, section, meshed.mesh(section));
    sendLight(request.world, meshed);
  }
  send(request.world, PIECES, request.type === "pieces" ? meshed.meshPieces(request.pieces) : meshed.meshPieces());
}

self.onmessage = ({ data }: MessageEvent<MeshRequest>) => handle(data);
