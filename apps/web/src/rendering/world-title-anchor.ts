import {
  Box2,
  Mesh,
  Plane,
  Raycaster,
  Vector2,
  Vector3,
  type Object3D,
  type PerspectiveCamera,
} from "three";
import type { Vec2 } from "../simulation/vector";
import { mobileMenuLayout } from "./mobile-menu-layout";
import { POST_HEIGHT } from "./wall-section";

/** Fit a centred rectangle inside the projected wall opening, with space for bloom. */
function scaleInsideRim(rim: Vector2[], centre: Vector2, halfSize: Vector2) {
  let scale = 1;
  for (const [index, start] of rim.entries()) {
    const end = rim[(index + 1) % rim.length]!;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const extent = Math.abs(dx) * halfSize.y + Math.abs(dy) * halfSize.x;
    if (extent <= 1e-8) continue;
    const distance = Math.abs(dx * (centre.y - start.y) - dy * (centre.x - start.x));
    scale = Math.min(scale, (distance * 0.94) / extent);
  }
  return scale;
}

/** Centre the reflected title on the visible arena, fitting at its fully raised height. */
export function createWorldTitleAnchor(root: Object3D) {
  const ray = new Raycaster(),
    plane = new Plane(new Vector3(0, 1, 0));
  const projectedBounds = new Box2();
  const rim: Vector2[] = [];
  const centre = new Vector2();
  const ndc = new Vector2(),
    projected = new Vector2(),
    halfSize = new Vector2(),
    point = new Vector3(),
    corner = new Vector3();
  return (
    camera: PerspectiveCamera,
    width: number,
    height: number,
    raisedY: number,
    outline: readonly Vec2[],
  ) => {
    if (!root.visible || width <= 0 || height <= 0) return;
    const face = root.getObjectByName("neon-text:CITADEL")?.children[0];
    if (!(face instanceof Mesh) || !face.geometry.boundingBox) return;
    camera.updateMatrixWorld(true);
    projectedBounds.makeEmpty();
    for (const [index, vertex] of outline.entries()) {
      corner.set(vertex.x, 0, vertex.y).project(camera);
      projectedBounds.expandByPoint(projected.set(corner.x, corner.y));
      corner.set(vertex.x, POST_HEIGHT, vertex.y).project(camera);
      (rim[index] ??= new Vector2()).set(corner.x, corner.y);
    }
    rim.length = outline.length;
    projectedBounds.getCenter(centre);
    const layout = mobileMenuLayout(width, height, false);
    const start = layout.controls.start;
    const bottom = 1 - (2 * (start.y - start.height / 2 - 8)) / height;
    centre.y = Math.max(centre.y, bottom + 24 / height);
    ndc.copy(centre);

    const animatedY = root.position.y;
    const originalScale = root.scale.x;
    const bounds = face.geometry.boundingBox;
    for (let step = 0; step < 4; step++) {
      plane.constant = -raisedY;
      ray.setFromCamera(ndc, camera);
      if (!ray.ray.intersectPlane(plane, point)) break;
      root.position.copy(point);
      root.updateMatrixWorld(true);
      if (step === 3) break;

      projectedBounds.makeEmpty();
      for (const x of [bounds.min.x, bounds.max.x])
        for (const y of [bounds.min.y, bounds.max.y])
          for (const z of [bounds.min.z, bounds.max.z]) {
            corner.set(x, y, z).applyMatrix4(face.matrixWorld).project(camera);
            projectedBounds.expandByPoint(projected.set(corner.x, corner.y));
          }
      projectedBounds.getSize(halfSize).multiplyScalar(0.5);
      const ratio = Math.min(
        1,
        layout.title.width / (halfSize.x * width),
        (centre.y - bottom) / halfSize.y,
        scaleInsideRim(rim, centre, halfSize),
      );
      if (!Number.isFinite(ratio) || ratio <= 0) break;
      // Tilt and perspective can offset the silhouette from the mesh origin.
      projectedBounds.getCenter(projected).sub(centre);
      if (
        ratio >= 0.999 &&
        Math.abs(projected.x) * width < 0.5 &&
        Math.abs(projected.y) * height < 0.5
      )
        break;
      ndc.sub(projected);
      root.scale.multiplyScalar(ratio);
      raisedY *= ratio;
    }
    root.position.y = animatedY * (root.scale.x / originalScale);
    root.updateMatrixWorld(true);
  };
}
