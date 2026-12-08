import type { ArenaGeometry, Fortress } from "./arena";
import { polygonEdges } from "./polygon";
import { angleDifference, angleOf, dot, sub } from "./vector";

type ArcLimits = readonly [start: number, end: number];
const outlines = new WeakMap<ArenaGeometry["vertices"], ReturnType<typeof polygonEdges>>();

/** Clip the part of the circle facing into play to the arena's inward wall planes. */
export function defenceArcLimits(
  arena: ArenaGeometry,
  home: Fortress,
  radius: number,
  wallInset = 0,
): ArcLimits | null {
  if (radius <= 0) return null;
  let edges = outlines.get(arena.vertices);
  if (!edges) {
    edges = polygonEdges(arena.vertices);
    outlines.set(arena.vertices, edges);
  }
  let start = -Infinity;
  let end = Infinity;
  for (const { start: wall, normal } of edges) {
    // On the circle, signed distance to a plane is centre distance plus r*cos(angle).
    const cosine = (wallInset - dot(sub(home.anchor, wall), normal)) / radius;
    if (cosine <= -1) continue;
    if (cosine >= 1) return null;
    const heading = angleDifference(angleOf(normal), home.direction);
    const limit = Math.acos(cosine);
    const first = heading - limit;
    const last = heading + limit;
    if (first > 1e-9 || last < -1e-9) return null;
    start = Math.max(start, first);
    end = Math.min(end, last);
  }
  // Scaled title actors can sit wholly inside the floor while they move into place.
  return start === -Infinity ? [-home.halfAngle, home.halfAngle] : [start, end];
}
