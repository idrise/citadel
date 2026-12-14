import { MAX_SWIPE_CURVE, spinBounce } from "./flight";
import { ARENA } from "./arena";
import { alive, type MatchState, type BallState } from "./types";
import { add, dot, length, scale, sub, unit, type Vec2 } from "./vector";

export const WALL_ESCAPE_AFTER = 4;
const RECOVERY_INTERVAL = 6;
// Radians/second added before wall grip: later unattended banks get stronger nudges.
export const WALL_ESCAPE_SPIN_STEP = 0.18;

/** Count real wall banks since the last bat/serve; never consume gameplay RNG.
 * Preserve existing spin direction, choosing a stable direction for a straight ball.
 * The usual grip, inward-departure and speed bounds still own the actual rebound. */
export function bounceWall(
  ball: Pick<BallState, "id" | "velocity" | "spin" | "wallBounces">,
  normal: Vec2,
) {
  const wallBounces = (ball.wallBounces ?? 0) + 1;
  let spin = Number.isFinite(ball.spin) ? (ball.spin ?? 0) : 0;
  if (wallBounces > WALL_ESCAPE_AFTER) {
    const direction = Math.sign(spin) || (ball.id % 2 === 0 ? 1 : -1);
    spin =
      direction *
      Math.min(
        MAX_SWIPE_CURVE,
        Math.abs(spin) + (wallBounces - WALL_ESCAPE_AFTER) * WALL_ESCAPE_SPIN_STEP,
      );
  }
  return { ...spinBounce(ball.velocity, normal, spin), wallBounces };
}

/** Spin alone can settle into another periodic orbit between parallel walls.
 * After one spin-assisted bank, send the next bank through a neutral guard
 * position. Prefer the smallest turn with room to react. No tracking bat
 * movement, seat preference, extra speed or steering between collisions. */
export function courtRebound(
  ball: Pick<BallState, "id" | "velocity" | "spin" | "wallBounces">,
  normal: Vec2,
  position: Vec2,
  state: Pick<MatchState, "arena" | "players">,
) {
  const bank = bounceWall(ball, normal);
  if (bank.wallBounces % RECOVERY_INTERVAL !== 0) return bank;
  const speed = length(ball.velocity);
  let best = -Infinity;
  let route: Vec2 | undefined;
  for (const home of state.arena.fortresses) {
    if (!alive(state.players[home.id]!)) continue;
    const axis = unit(home.direction);
    const delta = sub(add(home.anchor, scale(axis, ARENA.railRadius)), position);
    const distance = length(delta);
    if (distance < 1e-6) continue;
    const direction = scale(delta, 1 / distance);
    if (dot(direction, normal) < 0.12) continue;
    // Approach the front of a guard with at least 350 ms of flight where possible.
    const clear = dot(direction, axis) < -0.15 && distance >= speed * 0.35;
    const score = dot(direction, bank.velocity) + (clear ? 3 * speed : 0);
    if (score > best) {
      best = score;
      route = direction;
    }
  }
  return route
    ? {
        velocity: scale(route, speed),
        spin: 0,
        wallBounces: bank.wallBounces,
        recovered: true as const,
      }
    : bank;
}
