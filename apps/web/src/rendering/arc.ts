import type { CapsuleReflections } from "./capsule-reflections";
import type { BallReflections } from "./ball-reflections";
import { paddleMetal } from "./polished-metal";
import { ExtrudeGeometry, Mesh, MeshStandardMaterial, Shape } from "three";

export function arcMesh(
  radius: number,
  start: number,
  end: number,
  width: number,
  colour: number,
  height = 0.18,
  intensity = 0.5,
  orbs?: BallReflections,
  bank?: CapsuleReflections,
) {
  const geometry = arcGeometry(radius, start, end, width, height);
  const cap =
    height > 0.1
      ? paddleMetal(colour, false)
      : new MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: intensity });
  const side = paddleMetal(colour, true, orbs, bank);
  return new Mesh(geometry, [cap, side]);
}

export function arcGeometry(
  radius: number,
  start: number,
  end: number,
  width: number,
  height: number,
) {
  const shape = new Shape();
  shape.absarc(0, 0, radius + width / 2, start, end, false);
  shape.absarc(0, 0, radius - width / 2, end, start, true);
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.025,
    bevelThickness: 0.025,
    curveSegments: 32,
  });
  geometry.rotateX(Math.PI / 2);
  // ExtrudeGeometry assigns one normal per triangle. Restore the curved
  // surface normal on both arc faces without smoothing the ends or bevels.
  const normals = geometry.getAttribute("normal"),
    points = geometry.getAttribute("position");
  for (let i = 0; i < points.count; i++) {
    if (Math.abs(normals.getY(i)) > 0.001) continue;
    const x = points.getX(i),
      z = points.getZ(i),
      r = Math.hypot(x, z);
    const radial = (x * normals.getX(i) + z * normals.getZ(i)) / r;
    if (Math.abs(radial) > 0.99) {
      // Roll the surface normal from lip to lip. The environment, point
      // lights and nearby actors all see the same curvature.
      // The lower lip looks up 18 degrees and the upper one 39 degrees.
      const tilt = 0.81 + (0.49 * points.getY(i)) / height;
      const length = Math.hypot(1, tilt);
      const horizontal = Math.sign(radial) / (r * length);
      normals.setXYZ(i, x * horizontal, tilt / length, z * horizontal);
    }
  }
  return geometry;
}
