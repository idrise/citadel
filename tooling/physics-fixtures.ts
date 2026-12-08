import { createHash } from "node:crypto";
import {
  ARENA,
  FIXED_DT,
  createArena,
  fortress,
  railPosition,
} from "../apps/web/src/simulation/arena";
import { createMatch, stepMatch } from "../apps/web/src/simulation/match";
import { createPieceBodies } from "../apps/web/src/simulation/health";
import { readyBall } from "../apps/web/src/simulation/serving";
import { DEFAULT_OPTIONS, IDLE_INTENT, type MatchState } from "../apps/web/src/simulation/types";
import { add, normalise, scale, sub, unit } from "../apps/web/src/simulation/vector";
import { createFixedClock } from "../apps/web/src/session/fixed-clock";
import { MAX_SWIPE_CURVE } from "../apps/web/src/simulation/flight";

export const PHYSICS_CASES = [
  "corner-240",
  "grazing-120",
  "swipe-positive",
  "swipe-negative",
  "health-gap",
  "empty-sector",
  "eight-curves",
  "ball-swept",
  "ball-chain",
  "wall-ball",
] as const;
export type PhysicsCase = (typeof PHYSICS_CASES)[number];
export function physicsFixture(name: PhysicsCase, historical = false) {
  const state = createMatch(2026, 4, 8);
  if (historical) {
    // The reviewed traces were recorded on the original 18-unit square.
    state.arena = createArena(4, undefined, 0, 1, "compact");
    for (const player of state.players)
      player.pieces = createPieceBodies(player.id, state.arena, player.health.length);
    state.balls[0] = readyBall(state, state.balls[0]!.seat);
  }
  state.phase = "playing";
  const home = fortress(0, state.arena);
  const base = home.direction;
  const wall = Math.abs(home.anchor.x);
  const ball = state.balls[0]!;
  ball.phase = "active";
  ball.spin = 0;
  if (name === "ball-swept" || name === "ball-chain" || name === "wall-ball") {
    state.players.forEach((p) => p.health.fill(false));
    const positions =
      name === "ball-chain"
        ? [-0.7, 0, 0.7]
        : name === "wall-ball"
          ? [wall - 0.24, wall - 0.79]
          : [-1, 1];
    state.balls = positions.map((x, id) => ({
      ...ball,
      id,
      position: { x, y: 0 },
      velocity: {
        x:
          name === "wall-ball"
            ? 24
            : name === "ball-chain"
              ? [59.5, 0, -59.5][id]!
              : id
                ? -240
                : 240,
        y: 0,
      },
      spin: name === "ball-swept" && id === 0 ? -1.4 : 0,
    }));
  } else if (name === "corner-240" || name === "eight-curves") {
    // Isolated geometry fixtures: remove defending bodies to exercise repeated wall rebounds.
    state.players.forEach((player) => player.health.fill(false));
    if (name === "corner-240") {
      ball.position = { x: wall - 0.3, y: wall - 0.3 };
      ball.velocity = scale(unit(Math.PI / 4), 240);
    } else
      state.balls = Array.from({ length: 8 }, (_, id) => ({
        ...ball,
        id,
        position: { x: 0, y: -3.5 + id },
        velocity: { x: id % 2 ? 120 : -120, y: 0 },
        spin: (id % 2 ? 1 : -1) * MAX_SWIPE_CURVE,
      }));
  } else if (name === "empty-sector") {
    state.players[0]!.health.fill(false);
    ball.position = { x: -wall + 0.3, y: wall - 0.3 };
    ball.velocity = { x: -120, y: 120 };
  } else if (name === "health-gap") {
    state.players[0]!.health[0] = false;
    const body = state.players[0]!.pieces[0]!,
      direction = normalise(sub(body.position, home.anchor));
    ball.position = add(body.position, scale(direction, 0.8));
    ball.velocity = scale(direction, -120);
  } else {
    ball.position = railPosition(0, base, name.startsWith("swipe") ? 4.77 : 4.9, state.arena);
    ball.velocity = scale(unit(base), name === "grazing-120" ? -120 : -24);
    if (name.startsWith("swipe"))
      state.players[0]!.angle =
        base + (name === "swipe-positive" ? -1 : 1) * ARENA.paddleSpeed * FIXED_DT;
    else {
      state.players[0]!.angle = base + 0.23;
    }
  }
  return state;
}
const quantise = (value: number) => Number(value.toFixed(6));
export function replayPhysics(name: PhysicsCase, fps = 120, historical = false) {
  let state = physicsFixture(name, historical);
  const clock = createFixedClock();
  const hash = createHash("sha256");
  const events: MatchState["events"] = [];
  const options = {
    ...DEFAULT_OPTIONS,
    // These reviewed collision fixtures retain their originally authored swipe speed.
    pointerPaddleSpeed: ARENA.paddleSpeed,
    humanSeat: 0,
    serveTimeout: 10,
    maxBalls: 8,
    ballInterval: 999,
  };
  for (let frame = 0; frame < fps * 2; frame++)
    clock.advance(1 / fps, () => {
      if (state.phase === "finished") return;
      const direction = name === "swipe-negative" ? -1 : name === "swipe-positive" ? 1 : 0;
      const intent = direction
        ? { ...IDLE_INTENT, targetAngle: fortress(0, state.arena).direction + direction * 0.3 }
        : IDLE_INTENT;
      state = stepMatch(state, intent, options);
      events.push(...state.events);
      const sample = {
        tick: state.tick,
        rng: state.rng,
        phase: state.phase,
        health: state.players.map((p) => p.health),
        angles: state.players.map((p) => p.angle),
        pieces: state.players.map((p) => p.pieces),
        swipes: state.players.map((p) => p.swipe),
        stats: state.stats,
        winner: state.winner,
        // Retain the old digest schema; motion/events still cover the new bank response.
        balls: state.balls.map((ball) => ({ ...ball, striker: undefined, wallBounces: undefined })),
        events: state.events.map((event) => ({ ...event, savedPiece: undefined })),
      };
      hash.update(
        JSON.stringify(sample, (_, value: unknown) =>
          typeof value === "number" ? quantise(value) : value,
        ),
      );
    });
  return { name, ticks: state.tick, traceDigest: hash.digest("hex"), events, state };
}
