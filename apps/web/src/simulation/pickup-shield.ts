import { ARENA, fortress, type ArenaGeometry, type Fortress } from "./arena";
import { sweepCircle } from "./collision";
import { defenceArcLimits } from "./defence-arc";
import type { PlayerState } from "./types";
import { add, angleDifference, angleOf, length, scale, sub, type Vec2 } from "./vector";

// Slightly behind the bat face so the defender can still aim a normal return.
export const SHIELD_RADIUS = ARENA.railRadius - 0.12;
const COLLISION_RADIUS = SHIELD_RADIUS + ARENA.ballRadius;
const collisionArcs = new WeakMap<
  ArenaGeometry,
  Map<Fortress, ReturnType<typeof defenceArcLimits>>
>();

export const pickupShieldActive = (player: PlayerState, at: number) =>
  player.pickupShieldUntil !== undefined &&
  player.pickupShieldUntil - at > 1e-9 &&
  player.health.some(Boolean);

/** One-way arc. Balls behind it can leave freely, including revenge serves. */
export function sweepPickupShield(
  position: Vec2,
  velocity: Vec2,
  player: PlayerState,
  duration: number,
  arena: ArenaGeometry,
  at: number,
) {
  if (!pickupShieldActive(player, at)) return null;
  const home = fortress(player.id, arena);
  if (length(sub(position, home.anchor)) < COLLISION_RADIUS - 0.001) return null;
  const hit = sweepCircle(position, velocity, home.anchor, COLLISION_RADIUS, duration);
  if (!hit || !pickupShieldActive(player, at + hit.time)) return null;
  let arcs = collisionArcs.get(arena);
  if (!arcs) {
    arcs = new Map();
    collisionArcs.set(arena, arcs);
  }
  if (!arcs.has(home))
    arcs.set(home, defenceArcLimits(arena, home, COLLISION_RADIUS, ARENA.ballRadius));
  const limits = arcs.get(home);
  if (!limits) return null;
  const along = sub(add(position, scale(velocity, hit.time)), home.anchor);
  const midpoint = (limits[0] + limits[1]) / 2;
  const angle = midpoint + angleDifference(angleOf(along), home.direction + midpoint);
  return angle >= limits[0] - 1e-9 && angle <= limits[1] + 1e-9 ? hit : null;
}
