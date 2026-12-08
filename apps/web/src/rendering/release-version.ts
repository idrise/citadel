import { Box3, Vector3, type PerspectiveCamera } from "three";
import { createTexturedLettering } from "./textured-lettering";
/** A quiet fixed-size foreground label, inside the viewport's existing safe-area bounds. */
export function createReleaseVersion(
  camera: PerspectiveCamera,
  version: string,
  createLabel = createTexturedLettering(),
) {
  const root = createLabel(`V${version}`, 12, 0xa9bac8, 0.55);
  root.name = "release-version";
  camera.add(root);
  const size = new Box3().setFromObject(root).getSize(new Vector3());
  return {
    update(width: number, height: number) {
      const depth = 17,
        unit = (2 * Math.tan((camera.fov * Math.PI) / 360) * depth) / Math.max(1, height);
      root.scale.setScalar(unit);
      root.position.set(
        (width / 2 - 18 - size.x / 2) * unit,
        (-height / 2 + 18 + size.y / 2) * unit,
        -depth,
      );
    },
  };
}
