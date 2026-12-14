import { containersProtected } from "./protection";
import { advanceRally } from "./rally";
import { collectSupply } from "./supplies";
import { curveWarpedFlight, gravityCollectionReturn } from "./gravity-warp";
import { paddleReturn } from "./collision";
import { findBallImpact, type BallImpact, type Impact } from "./world-contact";
import { damagePiece, emit } from "./serving";
import { type BallState, type MatchOptions, type MatchState } from "./types";
import { add, length, scale, type Vec2 } from "./vector";
import { approachSlowdown } from "./slowdown";
import { contactSwipe, spinBounce, spinReturn, swipeCurve } from "./flight";
import { courtRebound } from "./wall-escape";

export const MAX_BALL_IMPACTS = 8;
export interface BallFlight {
  ball: BallState;
  struckPaddles: Set<number>;
  passedSupplies: Set<number>;
  impacts: number;
  speed: number;
  departure: Vec2;
}

/** Apply each active ball's clock and curvature once per tick, including queries. */
export function beginBallFlight(
  ball: BallState,
  dt: number,
  options: MatchOptions,
  state?: MatchState,
): BallFlight {
  advanceRally(ball, options.ballSpeed, dt, options.rallyAcceleration === true);
  Object.assign(
    ball,
    curveWarpedFlight(
      ball.velocity,
      ball.spin,
      ball.position,
      state?.pickups?.gravity,
      (state?.elapsed ?? 0) - dt,
      dt,
    ),
  );
  return {
    ball,
    struckPaddles: new Set(),
    passedSupplies: new Set(),
    impacts: 0,
    speed: length(ball.velocity),
    departure: ball.velocity,
  };
}

/** Resolve a single world contact. Used by the match-wide solver and read-only forecasts. */
export function resolveBallImpact(
  state: MatchState,
  flight: BallFlight,
  hit: Impact,
  previousAngles: number[],
  dt: number,
  elapsed: number,
  previousPieces: Vec2[][],
  stopAtFirstImpact = false,
  savedPiece?: number,
) {
  const { ball, struckPaddles, passedSupplies } = flight;
  const incoming = { ...ball.velocity };
  const at = state.elapsed - dt + elapsed;
  if (hit.type === "pickup") {
    passedSupplies.add(hit.piece);
    const rebound = spinBounce(ball.velocity, hit.normal, ball.spin);
    ball.velocity = rebound.velocity;
    ball.spin = rebound.spin;
    ball.position = add(ball.position, scale(hit.normal, (hit.separation ?? 0) + 0.0001));
    if (stopAtFirstImpact) return;
    const collection = collectSupply(state, ball, hit.piece, at);
    if (collection && collection.power === "gravity-warp")
      Object.assign(ball, gravityCollectionReturn(ball.velocity, hit.normal));
    const impact = {
      time: elapsed,
      normal: { ...hit.normal },
      incoming,
      outgoing: { ...ball.velocity },
      spin: ball.spin ?? 0,
    };
    if (collection) collection.impact = impact;
    else emit(state, "wall", ball.position, -1, null, { ballId: ball.id, impact });
    if (collection && collection.piece !== null)
      previousPieces[collection.seat]![collection.piece] = { ...collection.returnTo! };
    return;
  }
  if (hit.type === "piece" || hit.type === "shield") {
    if (stopAtFirstImpact) return;
    if (hit.type === "shield" || containersProtected(state.players[hit.seat]!, at)) {
      const rebound = spinBounce(ball.velocity, hit.normal, ball.spin);
      ball.velocity = rebound.velocity;
      ball.spin = rebound.spin;
      struckPaddles.clear();
      ball.position = add(ball.position, scale(hit.normal, (hit.separation ?? 0) + 0.0001));
      emit(state, "shield", ball.position, hit.seat, hit.type === "shield" ? null : hit.piece, {
        ballId: ball.id,
        impact: {
          time: elapsed,
          normal: { ...hit.normal },
          incoming,
          outgoing: { ...ball.velocity },
          spin: ball.spin ?? 0,
        },
      });
      return;
    }

    damagePiece(
      state,
      ball,
      hit.seat,
      hit.piece,
      {
        time: elapsed,
        normal: { ...hit.normal },
        incoming,
        outgoing: { x: 0, y: 0 },
        spin: ball.spin ?? 0,
      },
      at,
    );
    return;
  }
  if (hit.type === "paddle") {
    ball.wallBounces = 0;
    ball.striker = hit.seat;
    const angularVelocity =
      (state.players[hit.seat]!.angle -
        (previousAngles[hit.seat] ?? state.players[hit.seat]!.angle)) /
      dt;
    ball.velocity = spinReturn(
      paddleReturn(ball.velocity, hit.offset, hit.normal),
      hit.normal,
      ball.spin,
    );
    ball.spin = swipeCurve(
      contactSwipe(state.players[hit.seat]!.swipe, angularVelocity),
      incoming,
      hit.normal,
    );
    ball.slowSeat = null;
    struckPaddles.add(hit.seat);
    state.stats.paddleHits++;
    emit(state, "paddle", ball.position, hit.seat, null, {
      ballId: ball.id,
      ...(savedPiece === undefined ? {} : { savedPiece }),
      impact: {
        time: elapsed,
        normal: { ...hit.normal },
        incoming,
        outgoing: { ...ball.velocity },
        spin: ball.spin ?? 0,
      },
    });
  } else {
    const rebound = courtRebound(ball, hit.normal, ball.position, state);
    ball.velocity = rebound.velocity;
    ball.spin = rebound.spin;
    ball.wallBounces = rebound.wallBounces;
    emit(state, "wall", ball.position, -1, null, {
      ballId: ball.id,
      ...("recovered" in rebound ? { recovered: true as const } : {}),
      impact: {
        time: elapsed,
        normal: { ...hit.normal },
        incoming,
        outgoing: { ...ball.velocity },
        spin: ball.spin ?? 0,
      },
    });
  }
  ball.position = add(ball.position, scale(hit.normal, (hit.separation ?? 0) + 0.0001));
}

/** Single-ball path for isolated trajectory queries. Live matches use advanceBalls. */
export function advanceBall(
  state: MatchState,
  ball: BallState,
  previousAngles: number[],
  dt: number,
  options: MatchOptions,
  previousPieces: Vec2[][],
  stopAtFirstImpact = false,
): BallImpact | undefined {
  if (state.phase !== "playing" || ball.phase !== "active" || dt <= 0) return;
  const flight = beginBallFlight(ball, dt, options, state);
  let remaining = dt,
    elapsed = 0;
  while (
    remaining > 1e-7 &&
    flight.impacts < MAX_BALL_IMPACTS &&
    ball.phase === "active" &&
    state.phase === "playing"
  ) {
    const { seat, factor } = approachSlowdown(state, ball, options.slowdown);
    ball.slowSeat = seat;
    const velocity = scale(ball.velocity, factor);
    const hit = findBallImpact(
      state,
      flight,
      velocity,
      previousAngles,
      dt,
      elapsed,
      remaining,
      previousPieces,
    );
    const travel = Math.min(remaining, hit?.time ?? remaining);
    ball.position = add(ball.position, scale(velocity, travel));
    elapsed += travel;
    remaining -= travel;
    if (!hit) return;
    flight.impacts++;
    const report = stopAtFirstImpact ? { ...hit, position: { ...ball.position } } : undefined;
    resolveBallImpact(
      state,
      flight,
      hit,
      previousAngles,
      dt,
      elapsed,
      previousPieces,
      stopAtFirstImpact,
    );
    if (stopAtFirstImpact) return report;
  }
  if (remaining > 1e-7 && ball.phase === "active" && state.phase === "playing")
    state.stats.collisionCaps++;
}
