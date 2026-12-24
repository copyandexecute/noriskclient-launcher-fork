import { LiveHideout } from "../connection";
import type { ServerMessage, Vec3 } from "../protocol";
import type { House } from "./house";
import type { Visitors } from "./visitors";

export interface LiveHouseHooks {
  onChange(): void;
  onRefused(): void;
}

function furnish(house: House, message: ServerMessage): void {
  const { world, open } = house;
  if (message.type === "blocks") {
    message.blocks.forEach(([x, y, z, block]) => world.set(x, y, z, block));
    house.blocksChanged(message.blocks.map(([x, y, z]): Vec3 => [x, y, z]));
  } else if (message.type === "furniture") {
    world.furniture.set(message.piece.key, message.piece);
    open.mesh.furnitureChanged();
  } else if (message.type === "furniture_gone") {
    world.furniture.delete(message.key);
    open.mesh.furnitureChanged();
  } else if (message.type === "sign") {
    world.setSign(message.sign);
    open.mesh.signsChanged();
  } else if (message.type === "time") {
    world.time = message.time;
    open.mesh.setTime(message.time);
  }
}

export function followHouse(server: string, house: House, visitors: Visitors, hooks: LiveHouseHooks): LiveHideout {
  let newest = house.world;
  return new LiveHideout(
    server,
    { type: "watch", hideout: house.world.id },
    {
      onWorld: (world) => {
        if (world.version === newest.version) return;
        newest = world;
        void house.rebuild(world);
      },
      onMessage: (message) => {
        if (visitors.receive(message)) hooks.onChange();
        else if (message.type === "refused") hooks.onRefused();
        else furnish(house, message);
      },
      onClose: () => {
        visitors.clear();
        hooks.onChange();
      },
    },
  );
}
