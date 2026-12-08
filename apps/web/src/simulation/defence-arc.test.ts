import { expect, it } from "vite-plus/test";
import { ARENA, createArena, fortress, PLAYER_COUNTS } from "./arena";
import { beginArenaMorph, stepArenaMorph } from "./arena-morph";
import type { ArenaShape } from "./arena-variant";
import { defenceArcLimits } from "./defence-arc";
import { createMatch } from "./match";
import { SHIELD_RADIUS, sweepPickupShield } from "./pickup-shield";
import { polygonEdges } from "./polygon";
import { add, dot, scale, sub, unit, type Vec2 } from "./vector";

const shapes: ArenaShape[] = ["classic", "wide", "faceted", "compact", "spacious", "rounded"];
const clearance = (point: Vec2, edges: ReturnType<typeof polygonEdges>) =>
  Math.min(...edges.map(({ start, normal }) => dot(sub(point, start), normal)));

it.each(shapes)("joins the walls in every %s layout, including rotated boards", (shape) => {
  for (const count of PLAYER_COUNTS) {
    const arena = createArena(count, undefined, 0.31, 1, shape);
    const edges = polygonEdges(arena.vertices);
    for (const home of arena.fortresses) {
      for (const [radius, inset] of [
        [ARENA.railRadius, 0],
        [SHIELD_RADIUS, 0],
        [SHIELD_RADIUS + ARENA.ballRadius, ARENA.ballRadius],
      ] as const) {
        const [start, end] = defenceArcLimits(arena, home, radius, inset)!;
        const margin = (angle: number) =>
          clearance(add(home.anchor, scale(unit(home.direction + angle), radius)), edges);
        expect(start).toBeLessThan(0);
        expect(end).toBeGreaterThan(0);
        expect(margin(start)).toBeCloseTo(inset, 8);
        expect(margin(end)).toBeCloseTo(inset, 8);
        expect(margin(start - 0.0001)).toBeLessThan(inset);
        expect(margin(end + 0.0001)).toBeLessThan(inset);
        for (let i = 1; i < 8; i++)
          expect(margin(start + (i / 8) * (end - start))).toBeGreaterThan(inset);
      }
    }
  }
});

it.each(["wide", "rounded"] as const)(
  "reflects incoming balls beside both %s walls and lets balls leave from behind the Shield",
  (shape) => {
    const state = createMatch();
    const arena = createArena(4, undefined, 0.37, 1, shape);
    const home = fortress(0, arena);
    const player = state.players[0]!;
    player.pickupShieldUntil = 5;
    const collisionRadius = SHIELD_RADIUS + ARENA.ballRadius;
    const bounds = defenceArcLimits(arena, home, collisionRadius, ARENA.ballRadius)!;
    const edges = polygonEdges(arena.vertices);
    for (const [index, angle] of bounds.entries()) {
      const side = index === 0 ? -1 : 1;
      const nearWall = angle - side * 0.005;
      expect(Math.abs(nearWall)).toBeGreaterThan(home.halfAngle);
      const heading = unit(home.direction + nearWall);
      const approach = add(home.anchor, scale(heading, collisionRadius + 0.04));
      expect(clearance(approach, edges)).toBeGreaterThan(ARENA.ballRadius);
      const hit = sweepPickupShield(approach, scale(heading, -10), player, 0.01, arena, 1);
      expect(hit?.time).toBeCloseTo(0.004, 8);
      const behind = add(home.anchor, scale(heading, collisionRadius - 0.04));
      expect(sweepPickupShield(behind, scale(heading, 10), player, 0.01, arena, 1)).toBeNull();
    }
  },
);

it.each(shapes)("keeps arcs against the live %s walls through elimination morphs", (shape) => {
  const state = createMatch(3, 6);
  state.arena = createArena(6, undefined, 0.21, 1, shape);
  for (const eliminated of [1, 3, 5, 4]) {
    state.players[eliminated]!.health.fill(false);
    state.eliminations.push({ seat: eliminated, elapsed: 0 });
    beginArenaMorph(state);
    while (state.morph) {
      stepArenaMorph(state, 0.11);
      const edges = polygonEdges(state.arena.vertices);
      for (const player of state.players.filter((p) => p.health.some(Boolean))) {
        const home = fortress(player.id, state.arena);
        for (const radius of [ARENA.railRadius, SHIELD_RADIUS])
          for (const angle of defenceArcLimits(state.arena, home, radius)!)
            expect(
              clearance(add(home.anchor, scale(unit(home.direction + angle), radius)), edges),
            ).toBeCloseTo(0, 8);
      }
    }
  }
});
