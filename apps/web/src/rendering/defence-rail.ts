import { Mesh, MeshStandardMaterial, PlaneGeometry, Sphere, Vector3 } from "three";
import { ARENA, type ArenaGeometry, type Fortress } from "../simulation/arena";
import { defenceArcLimits } from "../simulation/defence-arc";

const INNER_RADIUS = ARENA.railRadius - 0.0375;
const OUTER_RADIUS = ARENA.railRadius + 0.0375;

export function createDefenceRail(colour: number) {
  const geometry = new PlaneGeometry(1, 1, 64, 1);
  geometry.boundingSphere = new Sphere(new Vector3(), OUTER_RADIUS);
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  const normals = geometry.getAttribute("normal");
  for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0);
  const material = new MeshStandardMaterial({
    color: colour,
    emissive: colour,
    emissiveIntensity: 0.15,
    transparent: true,
  });
  const mesh = new Mesh(geometry, material);
  mesh.visible = false;
  let previous: ArenaGeometry | undefined;
  let previousHome: Fortress | undefined;
  let previousScale = -1;
  let fitted = false;
  return {
    mesh,
    place(arena: ArenaGeometry, home: Fortress, scale: number, opacity: number) {
      mesh.position.set(home.anchor.x, 0.025, home.anchor.y);
      mesh.rotation.y = -home.direction;
      mesh.scale.setScalar(scale);
      mesh.material.opacity = opacity;
      if (arena !== previous || home !== previousHome || scale !== previousScale) {
        previous = arena;
        previousHome = home;
        previousScale = scale;
        const inner = defenceArcLimits(arena, home, INNER_RADIUS * scale);
        const outer = defenceArcLimits(arena, home, OUTER_RADIUS * scale);
        fitted = Boolean(inner && outer);
        if (inner && outer) {
          for (let i = 0; i < position.count; i++) {
            const inside = uv.getY(i) === 0;
            const radius = inside ? INNER_RADIUS : OUTER_RADIUS;
            const bounds = inside ? inner : outer;
            const angle = bounds[0] + uv.getX(i) * (bounds[1] - bounds[0]);
            position.setXYZ(i, Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
          }
          position.needsUpdate = true;
        }
      }
      mesh.visible = fitted;
    },
  };
}
