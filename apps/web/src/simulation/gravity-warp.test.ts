import { expect, it } from "vite-plus/test";
import { createArena, FIXED_DT } from "./arena";
import { beginArenaMorph, stepArenaMorph } from "./arena-morph";
import { curveFlight, MAX_SWIPE_CURVE } from "./flight";
import {
  createGravityWell,
  curveWarpedFlight,
  gravityForecast,
  gravityRadius,
} from "./gravity-warp";
import { createMatch, stepMatch } from "./match";
import { SUPPLIES } from "./supplies";
import { DEFAULT_OPTIONS } from "./types";
import { angleDifference, angleOf, dot, length, unit } from "./vector";

it("scales the field with the floor area across levels, rotations and shape sizes", () => {
  const square = gravityRadius(createArena(4));
  expect(square).toBeCloseTo(0.82 * Math.sqrt(400 / Math.PI));
  expect(gravityRadius(createArena(4, undefined, 0.7))).toBeCloseTo(square);
  expect(gravityRadius(createArena(4, undefined, 0, 1, "compact"))).toBeCloseTo(square * 0.9);
  expect(gravityRadius(createArena(4, undefined, 0, 1, "spacious"))).toBeCloseTo(square * 1.12);
  const hexagonArea = 3 * 15 ** 2 * Math.sin(Math.PI / 3);
  expect(gravityRadius(createArena(6))).toBeCloseTo(0.82 * Math.sqrt(hexagonArea / Math.PI));
  expect(gravityRadius(createArena(16))).toBeGreaterThan(square * 2.2);
});

it("resizes the active well as the surviving fortresses close in", () => {
  const state = createMatch(21, 6);
  state.phase = "playing";
  const well = createGravityWell(state.arena, { x: 2, y: 1 }, { x: 24, y: 0 }, 0, 7);
  state.pickups = { gravity: well };
  for (const seat of [1, 2, 4, 5]) {
    state.players[seat]!.health.fill(false);
    state.eliminations.push({ seat, elapsed: 0 });
  }
  beginArenaMorph(state);
  stepArenaMorph(state, state.morph!.duration * 0.5);
  expect(state.pickups.gravity!.radius).toBe(gravityRadius(state.arena));
  stepArenaMorph(state, state.morph!.duration);
  expect(state.arena.count).toBe(2);
  expect(state.pickups.gravity!.radius).toBe(gravityRadius(state.arena));
  expect(state.pickups.gravity!.radius).toBeLessThan(well.radius);
  expect(state.pickups.gravity!.until).toBe(well.until);
});

it.each([
  [2, 14, 1],
  [4, 24, -1],
  [6, 34, 1],
  [16, 58, -1],
] as const)(
  "whips a live shot past 90 degrees and adds signed spin in a %i-seat arena at %i units/s",
  (count, speed, side) => {
    let state = createMatch(21, count);
    state.phase = "playing";
    const well = createGravityWell(state.arena, { x: 0, y: 0 }, { x: -24, y: 0 }, 0, 7);
    well.velocity = { ...well.velocity, y: well.velocity.y * side };
    state.pickups = { gravity: well };
    Object.assign(state.balls[0]!, {
      phase: "active",
      position: { x: -0.7 * well.radius, y: side * 0.36 * well.radius },
      velocity: { x: speed, y: 0 },
      spin: 0,
    });
    let whip = 0;
    let peakSpin = 0;
    for (let i = 0; i < 120; i++) {
      state = stepMatch(state, undefined, { ...DEFAULT_OPTIONS, ballSpeed: speed }, FIXED_DT);
      if (state.events.some((event) => ["wall", "paddle", "damage"].includes(event.type))) break;
      const shot = state.balls[0]!;
      whip = Math.max(whip, -side * Math.atan2(shot.velocity.y, shot.velocity.x));
      peakSpin = Math.max(peakSpin, -side * (shot.spin ?? 0));
      expect(length(shot.velocity)).toBeCloseTo(speed, 8);
    }
    expect(whip).toBeGreaterThan(Math.PI / 2);
    expect(peakSpin).toBeGreaterThan(1);
    expect(peakSpin).toBeLessThanOrEqual(MAX_SWIPE_CURVE);
    expect(state.stats.collisionCaps).toBe(0);
  },
);

it("leaves spin to decay normally once a shot escapes the field or the well expires", () => {
  const well = createGravityWell(createArena(), { x: 0, y: 0 }, { x: 24, y: 0 }, 0, 7);
  const from = { x: 24, y: 0 };
  const shot = curveWarpedFlight(from, 0, { x: -2, y: 2 }, well, 0, 0.05);
  expect(Math.abs(shot.spin)).toBeGreaterThan(0.1);
  const coast = curveFlight(shot.velocity, shot.spin, FIXED_DT);
  expect(
    curveWarpedFlight(
      shot.velocity,
      shot.spin,
      { x: well.radius + 0.1, y: 0 },
      well,
      0.1,
      FIXED_DT,
    ),
  ).toEqual(coast);
  expect(curveWarpedFlight(shot.velocity, shot.spin, { x: 1, y: 0 }, well, 7, FIXED_DT)).toEqual(
    coast,
  );
});

it.each([2, 6, 16] as const)(
  "makes the %i-seat opening ball bend and spin on actual collection",
  (count) => {
    let state = createMatch(11, count);
    state.phase = "playing";
    state.supplies = [
      { id: 0, kind: "gravity-warp", age: SUPPLIES.fall, position: { x: 0, y: 0 } },
    ];
    Object.assign(state.balls[0]!, {
      phase: "active",
      position: { x: -1, y: 0 },
      velocity: { x: 14, y: 0 },
      spin: 0,
    });
    const options = { ...DEFAULT_OPTIONS, ballSpeed: 14, maxBalls: 1 };
    do state = stepMatch(state, undefined, options);
    while (!state.events.some((event) => event.type === "powerup") && state.tick < 10);
    const hit = state.events.find((event) => event.type === "powerup")!.impact!;
    expect(hit.spin).toBe(MAX_SWIPE_CURVE);
    expect(dot(hit.outgoing, hit.normal)).toBeGreaterThan(0);
    expect(Math.abs(angleDifference(angleOf(hit.outgoing), Math.PI))).toBeCloseTo(Math.PI / 5);
    for (let tick = 0; tick < 24; tick++) {
      state = stepMatch(state, undefined, options);
      expect(state.events).toEqual([]);
    }
    const ball = state.balls[0]!;
    expect(state.balls).toHaveLength(1);
    expect(
      Math.abs(angleDifference(angleOf(ball.velocity), angleOf(hit.outgoing))),
    ).toBeGreaterThan(0.44);
    expect(Math.abs(ball.spin!)).toBeGreaterThan(1);
    expect(length(ball.velocity)).toBeCloseTo(14, 8);
  },
);

it("projects moving and bouncing wells for bots without changing the real position or clock", () => {
  const arena = createArena(2);
  const well = createGravityWell(arena, { x: 6.4, y: 0 }, unit(-Math.PI / 5), 3, 3.2);
  const original = structuredClone(well);
  const samples = gravityForecast(well, arena, 3, 0.05, 10);
  expect(samples).toHaveLength(4);
  expect(samples[0]!.velocity.x).toBeCloseTo(9);
  expect(samples[1]!.velocity.x).toBeCloseTo(-9);
  expect(samples[2]!.position.x).toBeLessThan(samples[1]!.position.x);
  expect(well).toEqual(original);
  expect(length(samples[2]!.velocity)).toBeCloseTo(9);
});
