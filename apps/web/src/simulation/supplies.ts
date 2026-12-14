import { ARENA } from "./arena";
import { containCircle, carryPoint, polygonArea } from "./polygon";
import { freeContainerPosition } from "./health-placement";
import { activatePickup } from "./pickup-effects";
import { sample } from "./random";
import { emit } from "./serving";
import { alive, type BallState, type MatchState, type PowerPickup } from "./types";
import { length, scale, sub, unit } from "./vector";

export const SUPPLIES = {
  first: 4,
  interval: 8,
  cutoff: 60,
  fall: 1,
  lifetime: 14,
  radius: 0.48,
  maxPieces: 12,
} as const;
const POWER_FIRST = 8;
const POWER_INTERVAL = 20;
const POWER_ID_START = 1000;
const DROP_REFERENCE_WIDTH = 18;
const DROP_SPACING = 3.6; // Centre-to-centre arena units at the reference width.

export const PICKUP_NAMES: Record<PowerPickup, string> = {
  multiball: "Multiball",
  shield: "Shield",
  "gravity-warp": "Gravity Warp!",
};

/** Age both pickup types on the playing clock. Only health supplies have an opening budget. */
export function stepSupplies(state: MatchState, dt: number) {
  if (state.phase !== "playing") return;
  state.supplies = state.supplies
    .map((drop) => ({ ...drop, age: drop.age + dt }))
    .filter((drop) => drop.age < SUPPLIES.lifetime);
  if (state.elapsed < SUPPLIES.cutoff) {
    const count = state.difficulty?.pickupCount ?? 7;
    const interval = state.difficulty
      ? (SUPPLIES.cutoff - SUPPLIES.first) / Math.max(1, count)
      : SUPPLIES.interval;
    const scheduled = SUPPLIES.first + state.nextSupplyId * interval;
    if (state.nextSupplyId < count && state.elapsed + 1e-8 >= scheduled)
      dropSupply(state, state.nextSupplyId++);
  }

  const powers = state.difficulty?.powerPickups;
  if (!powers?.length) return;
  const index = state.pickups?.nextDrop ?? 0;
  const powerAt = state.pickups?.nextDropAt ?? POWER_FIRST + index * POWER_INTERVAL;
  if (state.elapsed + 1e-8 < powerAt) return;
  const stream = { rng: (state.supplySeed ^ 0x71a914ed) >>> 0 };
  const order = [...powers];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(sample(stream) * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  dropSupply(state, POWER_ID_START + index, order[index % order.length]!);
  const pickups = (state.pickups ??= {});
  pickups.nextDrop = index + 1;
  pickups.nextDropAt = Math.max(powerAt, state.elapsed) + POWER_INTERVAL;
}

function dropSupply(state: MatchState, id: number, kind?: PowerPickup) {
  const stream = { rng: state.supplyRng };
  const vertices = state.arena.vertices;
  const arenaScale = Math.sqrt(polygonArea(vertices)) / DROP_REFERENCE_WIDTH;
  const spacing = DROP_SPACING * arenaScale;
  const repeatSpacing = 2 * arenaScale;
  let position = { x: 0, y: 0 };
  let bestClearance = -Infinity;
  let bestNovelty = -Infinity;
  for (let attempt = 0; attempt < 32; attempt++) {
    const point = scale(
      unit(sample(stream) * Math.PI * 2),
      (1.5 + sample(stream) * 4) * arenaScale,
    );
    const candidate = containCircle(point, SUPPLIES.radius + 0.1, vertices);
    const clearance = Math.min(
      spacing,
      ...state.supplies.map((drop) => length(sub(candidate, drop.position))),
    );
    const novelty = state.lastSupplyPosition
      ? Math.min(repeatSpacing, length(sub(candidate, state.lastSupplyPosition)))
      : repeatSpacing;
    if (clearance > bestClearance || (clearance === bestClearance && novelty > bestNovelty)) {
      position = candidate;
      bestClearance = clearance;
      bestNovelty = novelty;
    }
    if (clearance >= spacing && novelty >= repeatSpacing) break;
  }
  state.supplyRng = stream.rng;
  state.lastSupplyPosition = { ...position };
  state.supplies.push({ id, position, age: 0, ...(kind ? { kind } : {}) });
  emit(state, "supply", position, -1, null, kind ? { power: kind } : {});
}

/** Last actual paddle/serve owns the collection; walls never transfer credit.
 * A departed player's ball cannot resurrect them. The caller resolves its physical rebound independently of the award. */
export function collectSupply(state: MatchState, ball: BallState, id: number, at = state.elapsed) {
  if (state.phase !== "playing") return false;
  const index = state.supplies.findIndex(
    (drop) => drop.id === id && drop.age >= SUPPLIES.fall && drop.age < SUPPLIES.lifetime,
  );
  const player = state.players[ball.striker ?? ball.seat];
  if (index < 0 || !player) return false;
  const drop = state.supplies[index]!;
  // A shot can outlive its striker. Only personal awards need a surviving recipient.
  if (drop.kind !== "multiball" && drop.kind !== "gravity-warp" && !alive(player)) return false;
  if (drop.kind) {
    state.supplies.splice(index, 1);
    activatePickup(state, drop.kind, ball, player.id, drop.position, at);
    return emit(state, "powerup", drop.position, player.id, null, {
      ballId: ball.id,
      power: drop.kind,
    });
  }
  if (player.health.filter(Boolean).length >= SUPPLIES.maxPieces) return false;
  let piece = player.health.findIndex((intact) => !intact);
  if (piece < 0) piece = player.health.length;
  const position = freeContainerPosition(player, state.arena, ARENA.pieceRadius);
  if (!position) return false;
  player.collectedFormation = true;
  player.health[piece] = true;
  player.pieces[piece] = { position, radius: ARENA.pieceRadius, velocity: { x: 0, y: 0 } };
  state.supplies.splice(index, 1);
  return emit(state, "collection", drop.position, player.id, piece, {
    ballId: ball.id,
    returnTo: position,
    radius: ARENA.pieceRadius,
  });
}

export function carrySupplies(
  state: MatchState,
  before: MatchState["arena"],
  after: MatchState["arena"],
) {
  state.supplies = state.supplies.map((drop) => ({
    ...drop,
    position: containCircle(
      carryPoint(drop.position, before.vertices, after.vertices),
      SUPPLIES.radius + 0.1,
      after.vertices,
    ),
  }));
}
