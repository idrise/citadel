import { Vector3 } from "three";
import { ARENA, type ArenaGeometry } from "../simulation/arena";
import { CAPSULE_HEIGHT } from "./health-piece";
import type { TitleFrame } from "./title-transition";

export function updateGameplayFraming(
  points: Vector3[],
  arena: ArenaGeometry,
  frame: TitleFrame,
): void {
  let count = 0;
  function include(x: number, y: number, z: number) {
    (points[count] ??= new Vector3()).set(x, y, z);
    count++;
  }
  // Keep the central rally visible even on boards with no capsules near their side walls.
  for (const p of arena.vertices) include(p.x * 0.88, 0.6, p.y * 0.88);
  for (const player of frame.state.players) {
    const appearance = frame.scales[player.id] ?? 1;
    for (const [index, body] of player.pieces.entries()) {
      if (!player.health[index]) continue;
      const gain = frame.pieceScales?.[player.id]?.[index] ?? 1;
      const radius = body.radius * appearance * gain;
      if (!radius) continue;
      const base = -(1 - gain) * 1.4;
      const top = base + (CAPSULE_HEIGHT * radius) / ARENA.pieceRadius;
      for (const x of [body.position.x - radius, body.position.x + radius])
        for (const z of [body.position.y - radius, body.position.y + radius]) {
          include(x, base, z);
          include(x, top, z);
        }
    }
  }
  points.length = count;
}
