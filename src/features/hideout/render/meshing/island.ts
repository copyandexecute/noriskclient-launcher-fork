export interface Island {
  x: number;
  z: number;
  radius: number;
  floor: number;
}

const CRUST = 4;
const DEPTH = 7;

const ripple = (angle: number): number => Math.sin(angle * 3 + 1) * 0.45 + Math.sin(angle * 7) * 0.35 + Math.sin(angle * 13 + 2) * 0.2;

export function isOnIsland(island: Island, x: number, y: number, z: number): boolean {
  const [dx, dz] = [x + 0.5 - island.x, z + 0.5 - island.z];
  const distance = Math.hypot(dx, dz);
  const wobble = ripple(Math.atan2(dz, dx));
  const share = distance / (island.radius + wobble);
  if (share > 1) return false;
  const rough = Math.sin(x * 1.7 + z * 0.6) * Math.cos(z * 1.3 - x * 0.4);
  const depth = CRUST + Math.sqrt(1 - share * share) * DEPTH + rough * 1.6 - (share > 0.9 ? 2 : 0);
  return y >= island.floor - depth;
}
