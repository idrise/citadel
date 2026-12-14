import { ARENA } from "./arena";
import { MULTIBALL_BONUS } from "./arena-tuning";
import { createGravityWell, GRAVITY_BALL_RADIUS, gravityRadius } from "./gravity-warp";
import { carryPoint, containCircle } from "./polygon";
import type { BallState, MatchOptions, MatchState, PowerPickup } from "./types";
import { add, length, scale, sub, unit, type Vec2 } from "./vector";

export const PICKUP_SECONDS = 7;

export function activatePickup(
  state: MatchState,
  kind: PowerPickup,
  ball: BallState,
  seat: number,
  position: Vec2,
  at: number,
) {
  const until = at + PICKUP_SECONDS;
  if (kind === "shield") {
    state.players[seat]!.pickupShieldUntil = until;
    return;
  }
  const effects = (state.pickups ??= {});
  if (kind === "multiball") effects.multiball = { position, seat, until };
  else effects.gravity = createGravityWell(state.arena, position, ball.velocity, at, until);
}

export function expirePickups(state: MatchState, at: number) {
  const effects = state.pickups;
  if (effects?.multiball && effects.multiball.until - at <= 1e-9) {
    delete effects.multiball;
    state.balls = state.balls.filter((ball) => !ball.temporary);
  }
  if (effects?.gravity && effects.gravity.until - at <= 1e-9) delete effects.gravity;
  for (const player of state.players)
    if (player.pickupShieldUntil !== undefined && player.pickupShieldUntil - at <= 1e-9)
      delete player.pickupShieldUntil;
}

export function carryGravityWell(
  state: MatchState,
  before: MatchState["arena"],
  after: MatchState["arena"],
) {
  const pickups = state.pickups;
  const well = pickups?.gravity;
  if (well && before !== after)
    pickups.gravity = {
      ...well,
      position: containCircle(
        carryPoint(well.position, before.vertices, after.vertices),
        GRAVITY_BALL_RADIUS,
        after.vertices,
      ),
      radius: gravityRadius(after),
    };
}

/** Launch the temporary wave in separated, outward lanes near the collection. */
export function spawnMultiball(state: MatchState, options: MatchOptions) {
  const wave = state.pickups?.multiball;
  if (!wave) return;
  let count = state.balls.filter((ball) => ball.temporary).length;
  // Early waves at most double the normal cap. Keep the full six-lane burst
  // from level 21 and in free play. Try opposing lanes first on smaller waves.
  const limit = Math.min(MULTIBALL_BONUS, state.difficulty?.maxBalls ?? MULTIBALL_BONUS);
  if (count >= limit) return;
  const pieces = state.players.flatMap((player) =>
    player.pieces.filter((_, i) => player.health[i]),
  );
  for (let i = 0; i < 4 * limit && count < limit; i++) {
    const ring = Math.floor(i / limit);
    const direction = unit(((i % limit) * 2 * Math.PI) / limit + (ring * Math.PI) / (2 * limit));
    const desired = add(wave.position, scale(direction, 0.9 + ring * 0.65));
    const position = containCircle(desired, ARENA.ballRadius + 0.12, state.arena.vertices);
    if (length(sub(position, desired)) > 0.02) continue;
    if (state.balls.some((ball) => length(sub(ball.position, position)) < ARENA.ballRadius * 3))
      continue;
    if (
      pieces.some(
        (piece) => length(sub(piece.position, position)) < piece.radius + ARENA.ballRadius + 0.2,
      )
    )
      continue;
    state.balls.push({
      id: state.nextBallId++,
      temporary: true,
      phase: "active",
      striker: wave.seat,
      seat: wave.seat,
      age: 0,
      position,
      velocity: scale(direction, options.ballSpeed),
      slowSeat: null,
      spin: 0,
      wallBounces: 0,
      ...(options.rallyAcceleration ? { rallyTime: 0 } : {}),
    });
    count++;
  }
}
