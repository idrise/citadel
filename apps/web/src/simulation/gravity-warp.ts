import type { ArenaGeometry } from "./arena";
import { sweepWalls } from "./collision";
import { curveFlight, MAX_SWIPE_CURVE, spinBounce } from "./flight";
import { containCircle, polygonArea } from "./polygon";
import type { GravityWell } from "./types";
import {
  add,
  angleDifference,
  angleOf,
  clamp,
  dot,
  length,
  scale,
  sub,
  unit,
  type Vec2,
} from "./vector";

export const GRAVITY_BALL_RADIUS = 0.38;
const GRAVITY_SPEED = 9;
const FIELD_RADIUS_FRACTION = 0.82;
const MAX_FIELD_TURN = 19; // Radians per second, before the regular spin curve.

/** Use the radius of a circle with the same floor area, across shapes and morphs. */
export function gravityRadius(arena: ArenaGeometry) {
  return FIELD_RADIUS_FRACTION * Math.sqrt(polygonArea(arena.vertices) / Math.PI);
}

export function createGravityWell(
  arena: ArenaGeometry,
  position: Vec2,
  rebound: Vec2,
  at: number,
  until: number,
): GravityWell {
  return {
    position: containCircle(position, GRAVITY_BALL_RADIUS, arena.vertices),
    velocity: scale(unit(angleOf(rebound) + Math.PI / 5), GRAVITY_SPEED),
    radius: gravityRadius(arena),
    updatedAt: at,
    until,
  };
}

/** Send the collecting shot off on the same side the well starts rolling toward. */
export function gravityCollectionReturn(rebound: Vec2, normal: Vec2) {
  const face = angleOf(normal);
  const offset = angleDifference(angleOf(rebound), face);
  const bank = clamp(offset + Math.PI / 5, -Math.PI * 0.4, Math.PI * 0.4);
  return { velocity: scale(unit(face + bank), length(rebound)), spin: MAX_SWIPE_CURVE };
}

/** Gravity bends the heading and feeds signed spin into the usual rally curve.
 * Scale by field radii travelled per second so fast and slow shots both bank hard. */
export function curveWarpedFlight(
  velocity: Vec2,
  spin: number | undefined,
  position: Vec2,
  well: GravityWell | undefined,
  at: number,
  dt: number,
) {
  const flight = curveFlight(velocity, spin, dt);
  if (!well || dt <= 0 || at >= well.until || at < well.updatedAt - 1e-8) return flight;

  const delta = sub(well.position, position);
  const distance = length(delta);
  const fraction = distance / well.radius;
  const speed = length(velocity);
  if (fraction >= 1 || distance < 1e-8 || speed < 1e-8) return flight;

  const inward = scale(delta, 1 / distance);
  const relative = sub(flight.velocity, well.velocity);
  const relativeSpeed = length(relative) || 1;
  const sideways = (relative.x * inward.y - relative.y * inward.x) / relativeSpeed;
  const radialTurn = (flight.velocity.x * inward.y - flight.velocity.y * inward.x) / speed;
  // Keep a little circulation for a head-on shot through the centre.
  const wrap = sideways + 0.16 * (1 - Math.abs(sideways)) * (1 - fraction);
  const influence = (1 - fraction ** 2) ** 1.45 * Math.min(1, fraction / 0.09);
  const seconds = Math.min(dt, well.until - at);
  const pull = influence * (speed / well.radius);
  // Release a departing shot from the strongest pull so it can carry its spin away.
  const approach = dot(relative, inward) / relativeSpeed;
  const grip = 0.4 + 0.6 * clamp((approach + 0.3) / 0.7, 0, 1);
  const turn =
    clamp(pull * grip * (7.2 * radialTurn + 2.4 * wrap), -MAX_FIELD_TURN, MAX_FIELD_TURN) * seconds;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const v = flight.velocity;
  return {
    velocity: { x: v.x * c - v.y * s, y: v.x * s + v.y * c },
    spin: clamp(flight.spin + 10 * pull * seconds * wrap, -MAX_SWIPE_CURVE, MAX_SWIPE_CURVE),
  };
}

/** Same moving and bouncing well for gameplay and read-only shot forecasts. */
export function moveGravityWell(well: GravityWell, arena: ArenaGeometry, at: number): GravityWell {
  const updatedAt = Math.min(at, well.until);
  let remaining = updatedAt - well.updatedAt;
  if (remaining <= 1e-8) return well;
  let { position, velocity } = well;
  for (let i = 0; i < 8 && remaining > 1e-8; i++) {
    const hit = sweepWalls(position, velocity, remaining, arena, GRAVITY_BALL_RADIUS).sort(
      (a, b) => a.time - b.time,
    )[0];
    const travel = Math.min(remaining, hit?.time ?? remaining);
    position = add(position, scale(velocity, travel));
    if (!hit) break;
    remaining -= travel;
    position = add(position, scale(hit.normal, (hit.separation ?? 0) + 0.0001));
    velocity = spinBounce(velocity, hit.normal, 0).velocity;
  }
  return { ...well, position, velocity, updatedAt };
}

export function gravityForecast(
  well: GravityWell | undefined,
  arena: ArenaGeometry,
  at: number,
  step: number,
  steps: number,
): readonly GravityWell[] {
  const samples = [];
  for (let i = 0; well && i < steps && at + i * step < well.until; i++) {
    well = moveGravityWell(well, arena, at + i * step);
    samples.push(well);
  }
  return samples;
}
