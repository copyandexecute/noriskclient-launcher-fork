export const LOOK = { yaw: 45, pitch: 34, fov: 14, tall: 14, tallOnPhone: 17 };

const DEGREE = Math.PI / 180;

export interface Ground {
  x: number;
  z: number;
}

export function towardCamera(yaw: number): Ground {
  return { x: Math.sin(yaw * DEGREE), z: Math.cos(yaw * DEGREE) };
}

export function fromScreen(x: number, down: number, yaw: number): Ground {
  const camera = towardCamera(yaw);
  return { x: x * camera.z + down * camera.x, z: down * camera.z - x * camera.x };
}

export const risePerBlock = (): number => Math.tan(LOOK.pitch * DEGREE);
