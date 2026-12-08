import { carrySupplies } from "./supplies";
import { carryGravityWell } from "./pickup-effects";
import { arenaMorphDuration, arenaMorphPhase, morphPosts } from "./arena-transition";
import {
  ARENA,
  arenaSeatCount,
  batRadius,
  batHalfAngle,
  createArena,
  fortress,
  type ArenaGeometry,
  type PlayerCount,
} from "./arena";
import { fitDefenceLimits } from "./defence-limits";
import { carryPoint, containCircle } from "./polygon";
import { matchOutlines, blendOutline } from "./outline-transition";
import { alive, type MatchState, type ArenaMorph } from "./types";
import { add, angleDifference, length, scale, sub } from "./vector";

/** Survivors keep their IDs, relative rail position and orientation; no roster renumbering. */
export function beginArenaMorph(state: MatchState): void {
  if (!state.eliminations.length) return;
  const survivors = state.players.filter(alive).map((player) => player.id);
  if (survivors.length < 2) return;
  const count = survivors.length as PlayerCount;
  // Leave a corner vacant with three survivors, including during a morph to the square.
  if ((state.morph?.to.count ?? state.arena.count) === arenaSeatCount(count)) return;
  const batScale =
    state.difficulty?.batScale ??
    (state.arena.batProfile
      ? Math.asin(
          Math.min(
            1,
            (batRadius(state.arena) * Math.sin(batHalfAngle(state.arena))) / ARENA.batRadius,
          ),
        ) / ARENA.batHalfAngle
      : (state.arena.batHalfAngle ?? ARENA.batHalfAngle) / ARENA.batHalfAngle);
  const template = createArena(
    count,
    survivors,
    0,
    batScale,
    state.arena.variant,
    state.arena.batProfile,
  );
  let alignment = 0,
    turn = 0;
  for (const id of survivors) {
    const source = fortress(id, state.arena).anchor,
      target = fortress(id, template).anchor;
    alignment += target.x * source.x + target.y * source.y;
    turn += target.x * source.y - target.y * source.x;
  }
  // Least-squares rotation shares the adjustment across survivors, rather than pinning
  // the first survivor and making the opposite walls sweep the remaining full angle.
  const target = createArena(
    count,
    survivors,
    Math.atan2(turn, alignment),
    batScale,
    state.arena.variant,
    state.arena.batProfile,
  );
  // Retain eliminated seat metadata for event consumers/camera; those seats never defend again.
  target.fortresses.push(...state.arena.fortresses.filter((seat) => !survivors.includes(seat.id)));
  const travel = Math.max(
    ...survivors.map((id) =>
      length(sub(fortress(id, target).anchor, fortress(id, state.arena).anchor)),
    ),
  );
  const previous = state.morph;
  const postSource = previous ? morphPosts(previous) : undefined;
  const timeBudget = previous ? Math.max(0.8, previous.duration - previous.elapsed) : 2.4;
  const duration = arenaMorphDuration(travel, timeBudget, postSource?.lift ?? 1);
  state.morph = {
    ...(postSource ? { postSource } : {}),
    from: state.arena,
    to: target,
    outline: matchOutlines(state.arena.vertices, target.vertices),
    elapsed: 0,
    duration,
  };
}

function interpolate(morph: ArenaMorph, amount: number): ArenaGeometry {
  const { from, to } = morph;
  return fitDefenceLimits({
    ...from,
    count: to.count,
    vertices: blendOutline(morph.outline, amount),
    fortresses: from.fortresses.map((before) => {
      const after = fortress(before.id, to);
      const turn = angleDifference(after.direction, before.direction);
      return {
        ...before,
        anchor: add(scale(before.anchor, 1 - amount), scale(after.anchor, amount)),
        direction: before.direction + turn * amount,
        halfAngle: before.halfAngle + (after.halfAngle - before.halfAngle) * amount,
      };
    }),
  });
}
export function stepArenaMorph(state: MatchState, dt: number): void {
  const morph = state.morph;
  if (!morph) return;
  const elapsed = Math.min(morph.duration, morph.elapsed + dt);
  const nextMorph = { ...morph, elapsed };
  const eased = arenaMorphPhase(nextMorph).shape;
  const before = state.arena;
  const after = eased === 0 ? morph.from : eased === 1 ? morph.to : interpolate(morph, eased);
  for (const player of state.players) {
    if (!alive(player)) continue;
    const oldSeat = fortress(player.id, before),
      newSeat = fortress(player.id, after);
    const turn = angleDifference(newSeat.direction, oldSeat.direction);
    const rotate = (point: { x: number; y: number }) => ({
      x: point.x * Math.cos(turn) - point.y * Math.sin(turn),
      y: point.x * Math.sin(turn) + point.y * Math.cos(turn),
    });
    player.angle += turn;
    for (const body of player.pieces) {
      body.position = add(newSeat.anchor, rotate(sub(body.position, oldSeat.anchor)));
      body.position = containCircle(body.position, body.radius + 0.03, after.vertices);
      body.velocity = rotate(body.velocity);
    }
    const bot = state.bots[player.id]!;
    bot.targetAngle += turn;
    if (bot.serveTarget)
      bot.serveTarget = carryPoint(bot.serveTarget, before.vertices, after.vertices);
  }
  for (const ball of state.balls) {
    if (ball.phase !== "active") continue;
    // Carry the floor coordinates, rather than sweeping an advancing wall over a live ball.
    // Flight velocity, spin, clocks and the collision integrator are unchanged.
    ball.position = containCircle(
      carryPoint(ball.position, before.vertices, after.vertices),
      ARENA.ballRadius + 0.0001,
      after.vertices,
    );
    ball.slowSeat = null;
  }
  carrySupplies(state, before, after);
  carryGravityWell(state, before, after);
  state.arena = after;
  state.morph = elapsed >= morph.duration ? null : nextMorph;
}
