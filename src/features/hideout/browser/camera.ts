import type { PerspectiveCamera } from "three";
import { distanceOf, eyeOf, type Rect, type View } from "./view";

const AROUND = 160;

export function placeCamera(camera: PerspectiveCamera, view: View, rect: Rect, width: number, height: number): void {
  const distance = distanceOf(view);
  camera.fov = (view.fov * 180) / Math.PI;
  camera.aspect = rect.width / rect.height;
  camera.near = Math.max(0.5, distance - AROUND);
  camera.far = distance + AROUND;
  camera.setViewOffset(rect.width, rect.height, -rect.x, -rect.y, width, height);
  camera.projectionMatrix.elements[0] /= view.stretch;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.position.set(...eyeOf(view));
  camera.lookAt(...view.target);
  camera.updateMatrixWorld();
}
