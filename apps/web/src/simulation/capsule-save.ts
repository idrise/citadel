import { FIXED_DT } from "./arena";
import type { BallFlight } from "./ball";
import { sweepBalls } from "./ball-contact";
import { curveWarpedFlight, moveGravityWell } from "./gravity-warp";
import { containersProtected } from "./protection";
import type { BallState, MatchState } from "./types";
import { add, dot, scale, sub, type Vec2 } from "./vector";
import { findBallImpact } from "./world-contact";

const SAVE_HORIZON = 0.32;
interface SaveContact {
  dt: number;
  elapsed: number;
  travel: number;
  previousAngles: number[];
  previousPieces: Vec2[][];
  factor: number;
  others: { ball: BallState; velocity: Vec2 }[];
}

/** Replay the incoming segment with the local bat held in its start-of-tick pose.
 * Other colliders move through this tick and hold their end poses in the forecast. */
export function predictSavedPiece(
  state: MatchState,
  flight: BallFlight,
  seat: number,
  contact: SaveContact,
): number | undefined {
  const player = state.players[seat]!;
  const heldAngle = contact.previousAngles[seat] ?? player.angle;
  if (Math.abs(player.angle - heldAngle) < 1e-6) return;
  const at = state.elapsed - contact.dt + contact.elapsed;
  const horizon = contact.travel + SAVE_HORIZON;
  if (containersProtected(player, at + horizon)) return;
  const ball = { ...flight.ball };
  const trial = { ...flight, ball };
  const players = state.players.map((p) => (p === player ? { ...p, angle: heldAngle } : p));
  const held = { ...state, players };
  const angles = players.map((p) => p.angle);
  const pieces = state.players.map((p) => p.pieces.map((body) => body.position));
  let elapsed = 0;
  let duration = Math.max(0, contact.dt - contact.elapsed);
  let well = state.pickups?.gravity;
  while (elapsed < horizon) {
    const currentTick = elapsed === 0 && duration > 1e-7;
    if (!currentTick) {
      duration = Math.min(FIXED_DT, horizon - elapsed);
      if (well) well = moveGravityWell(well, state.arena, at + elapsed);
      Object.assign(
        ball,
        curveWarpedFlight(ball.velocity, ball.spin, ball.position, well, at + elapsed, duration),
      );
    }
    const velocity = scale(ball.velocity, contact.factor);
    const impact = findBallImpact(
      held,
      trial,
      velocity,
      currentTick ? contact.previousAngles : angles,
      currentTick ? contact.dt : FIXED_DT,
      currentTick ? contact.elapsed : 0,
      duration,
      currentTick ? contact.previousPieces : pieces,
      at + elapsed,
    );
    for (const other of contact.others) {
      const projected = {
        ...other.ball,
        position: add(other.ball.position, scale(other.velocity, elapsed)),
      };
      const collision = sweepBalls(ball, projected, velocity, other.velocity, duration);
      if (
        collision &&
        (!impact || collision.time < impact.time) &&
        dot(sub(velocity, other.velocity), collision.normal) < -1e-8
      )
        return;
    }
    if (impact) {
      if (
        impact.type === "piece" &&
        impact.seat === seat &&
        !containersProtected(player, at + elapsed + impact.time)
      )
        return impact.piece;
      return;
    }
    ball.position = add(ball.position, scale(velocity, duration));
    elapsed += duration;
  }
}
