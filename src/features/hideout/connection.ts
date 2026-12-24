import type { Catalog, ClientMessage, FirstMessage, HideoutListing, ServerMessage } from "./protocol";
import { type HideoutWorld, readSnapshot } from "./world";

export const HIDEOUT_URL: string = import.meta.env.VITE_HIDEOUT_URL ?? "https://hideout.norisk.gg";

async function load(path: string, signal?: AbortSignal): Promise<Response> {
  const response = await fetch(HIDEOUT_URL + path, { signal });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response;
}

export async function loadHideouts(signal?: AbortSignal): Promise<HideoutListing[]> {
  return (await (await load("/hideouts", signal)).json()).hideouts;
}

export async function loadWorld(id: string, signal?: AbortSignal): Promise<HideoutWorld> {
  return readSnapshot(await (await load(`/hideouts/${id}/world`, signal)).arrayBuffer());
}

export async function loadCatalog(): Promise<Catalog> {
  return (await load("/catalog")).json();
}

export async function loadPack(catalog: Catalog): Promise<ArrayBuffer> {
  return (await load(catalog.pack)).arrayBuffer();
}

export interface LiveHandlers {
  onWorld(world: HideoutWorld): void;
  onMessage(message: ServerMessage): void;
  onClose(): void;
}

export class LiveHideout {
  private readonly socket: WebSocket;
  private inOrder: Promise<void> = Promise.resolve();
  private closed = false;

  constructor(first: FirstMessage, handlers: LiveHandlers) {
    this.socket = new WebSocket(`${HIDEOUT_URL.replace(/^http/, "ws")}/live`);
    this.socket.binaryType = "arraybuffer";
    this.socket.onopen = () => this.socket.send(JSON.stringify(first));
    this.socket.onmessage = ({ data }) => {
      this.inOrder = this.inOrder
        .then(async () => {
          if (typeof data === "string") {
            if (!this.closed) handlers.onMessage(JSON.parse(data));
            return;
          }
          const world = await readSnapshot(data);
          if (!this.closed) handlers.onWorld(world);
        })
        .catch(() => this.socket.close());
    };
    this.socket.onclose = () => {
      void this.inOrder.then(() => {
        if (!this.closed) handlers.onClose();
        this.closed = true;
      });
    };
  }

  send(message: ClientMessage): void {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  close(): void {
    this.closed = true;
    this.socket.close();
  }
}
