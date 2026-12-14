import { expect, it } from "vite-plus/test";
import { ARENA, FIXED_DT, fortress, type PlayerCount } from "./arena";
import { MAX_LIVE_BALLS, MULTIBALL_BONUS } from "./arena-tuning";
import { advanceBalls } from "./balls";
import { botTargets } from "./bot-shot";
import { levelDifficulty } from "./difficulty";
import { resolveLevel } from "./levels";
import { createMatch, stepMatch } from "./match";
import { GRAVITY_BALL_RADIUS } from "./gravity-warp";
import { PICKUP_SECONDS } from "./pickup-effects";
import { pickupShieldActive, SHIELD_RADIUS } from "./pickup-shield";
import { polygonArea, polygonEdges } from "./polygon";
import { sample } from "./random";
import { containersProtected } from "./protection";
import { damagePiece } from "./serving";
import { collectSupply, stepSupplies, SUPPLIES } from "./supplies";
import { DEFAULT_OPTIONS, type BallState, type MatchState, type PowerPickup } from "./types";
import { add, dot, length, scale, sub, unit, type Vec2 } from "./vector";

function playing(count: PlayerCount = 4, health = 3) {
  const state = createMatch(21, count, health, 79);
  state.phase = "playing";
  state.elapsed = 2;
  return state;
}

function active(id: number, seat: number, position: Vec2, velocity: Vec2): BallState {
  return { id, seat, position, velocity, phase: "active", age: 0, slowSeat: null };
}

function stage(state: MatchState, kind: PowerPickup, age: number = SUPPLIES.fall) {
  state.supplies.push({ id: 1000, kind, age, position: { x: 0, y: 0 } });
}

function advance(state: MatchState, dt = FIXED_DT) {
  advanceBalls(
    state,
    state.balls,
    state.players.map((p) => p.angle),
    dt,
    DEFAULT_OPTIONS,
    state.players.map((p) => p.pieces.map((piece) => piece.position)),
  );
}

it("cycles seeded powers after the health cutoff, including on the opening level", () => {
  const scheduled = (seed: number, level = 1, override?: readonly PowerPickup[]) => {
    const state = createMatch(
      1,
      4,
      3,
      seed,
      override ? resolveLevel(level, { powerPickups: override }) : levelDifficulty(level),
    );
    state.elapsed = 8;
    stepSupplies(state, FIXED_DT);
    expect(state.supplies).toHaveLength(0);
    state.phase = "playing";
    const drops = [];
    for (let second = 0; second <= 149; second++) {
      state.elapsed = second;
      stepSupplies(state, 1);
      drops.push(
        ...state.supplies
          .filter((drop) => drop.age === 0)
          .map(({ id, kind, position }) => ({ id, kind, position, second })),
      );
      expect(state.supplies.filter((drop) => drop.kind).length).toBeLessThanOrEqual(1);
    }
    return drops;
  };
  const opening = scheduled(79);
  expect(opening.map((drop) => drop.second)).toEqual([8, 28, 48, 68, 88, 108, 128, 148]);
  expect(new Set(opening.map((drop) => drop.id)).size).toBe(opening.length);
  const order = opening.slice(0, 3).map((drop) => drop.kind);
  expect(new Set(order)).toEqual(new Set(["gravity-warp", "multiball", "shield"]));
  expect(opening.map((drop) => drop.kind)).toEqual([...order, ...order, ...order.slice(0, 2)]);
  expect(scheduled(79)).toEqual(opening);
  expect(scheduled(80)).not.toEqual(opening);
  const health = scheduled(100, 100).filter((drop) => !drop.kind);
  expect(health.map((drop) => drop.second)).toEqual([4, 12, 20, 28, 36, 44, 52]);
  expect(scheduled(79, 1, [])).toEqual([]);
  const single = scheduled(79, 1, ["shield"]);
  expect(single.map((drop) => drop.second)).toEqual(opening.map((drop) => drop.second));
  expect(single.every((drop) => drop.kind === "shield")).toBe(true);
});

it("resumes a late power schedule with one drop and a full interval before its successor", () => {
  const state = createMatch(1, 4, 3, 79, levelDifficulty(1));
  state.phase = "playing";
  state.elapsed = 100;
  // A snapshot taken before recurring powers stored only its drop count.
  state.pickups = { nextDrop: 3 };
  stepSupplies(state, 0);
  expect(state.supplies).toMatchObject([{ id: 1003 }]);
  stepSupplies(state, 0);
  state.elapsed = 119;
  stepSupplies(state, 19);
  expect(state.supplies).toEqual([]);
  expect(state.pickups).toMatchObject({ nextDrop: 4, nextDropAt: 120 });
  state.elapsed = 120;
  stepSupplies(state, 1);
  expect(state.supplies).toMatchObject([{ id: 1004 }]);
  state.phase = "finished";
  state.elapsed = 140;
  stepSupplies(state, 20);
  expect(state.pickups.nextDrop).toBe(5);
});

it.each(["multiball", "shield", "gravity-warp"] as const)(
  "awards %s to a living last striker at full health and consumes a contested drop only once",
  (kind) => {
    const state = playing(4, 12);
    stage(state, kind, SUPPLIES.fall - 0.2);
    state.balls = [
      { ...active(0, 2, { x: -1, y: 0 }, { x: 24, y: 0 }), striker: 0 },
      active(1, 1, { x: 1, y: 0 }, { x: -24, y: 0 }),
    ];
    expect(collectSupply(state, state.balls[0]!, 1000)).toBe(false);
    state.supplies[0]!.age = SUPPLIES.lifetime;
    expect(collectSupply(state, state.balls[0]!, 1000)).toBe(false);
    state.supplies[0]!.age = SUPPLIES.fall;
    expect(botTargets(state, 0, { x: -1, y: 0 }).some((target) => target.supplyId === 1000)).toBe(
      true,
    );
    advance(state, 0.02);
    const awards = state.events.filter((event) => event.type === "powerup");
    expect(awards).toMatchObject([{ seat: 0, ballId: 0, power: kind, piece: null }]);
    const impact = awards[0]!.impact!;
    if (kind === "gravity-warp") {
      expect(impact.outgoing.y).toBeLessThan(-10);
      expect(length(impact.outgoing)).toBeCloseTo(24);
      expect(impact.spin).toBeGreaterThan(1);
    } else expect(impact.outgoing).toEqual({ x: -24, y: 0 });
    expect(state.supplies).toHaveLength(0);
    expect(state.players[0]!.health.filter(Boolean)).toHaveLength(12);
    expect(state.events.some((event) => event.type === "collection")).toBe(false);
  },
);

it.each(["multiball", "gravity-warp"] as const)(
  "activates %s when an eliminated striker's shot reaches the drop",
  (kind) => {
    const state = playing();
    stage(state, kind);
    state.players[0]!.health.fill(false);
    state.balls = [{ ...active(0, 2, { x: -1, y: 0 }, { x: 24, y: 0 }), striker: 0 }];
    advance(state, 0.02);
    expect(state.supplies).toHaveLength(0);
    expect(state.events.filter((event) => event.type === "powerup")).toMatchObject([
      { seat: 0, power: kind, ballId: 0 },
    ]);
    expect(state.events.some((event) => event.type === "wall")).toBe(false);
    const next = stepMatch(state, undefined, DEFAULT_OPTIONS);
    if (kind === "multiball") {
      expect(next.balls.filter((ball) => ball.temporary)).toHaveLength(MULTIBALL_BONUS);
    } else expect(next.pickups?.gravity).toBeDefined();
    expect(next.players[0]!.health.some(Boolean)).toBe(false);
  },
);

it("leaves Shield for a living striker instead of transferring it to the server", () => {
  const state = playing();
  stage(state, "shield");
  state.players[0]!.health.fill(false);
  state.balls = [{ ...active(0, 2, { x: -1, y: 0 }, { x: 24, y: 0 }), striker: 0 }];
  advance(state, 0.02);
  expect(state.supplies).toHaveLength(1);
  expect(state.players.every((player) => player.pickupShieldUntil === undefined)).toBe(true);
  state.balls = [active(1, 1, { x: 1, y: 0 }, { x: -24, y: 0 })];
  advance(state, 0.02);
  expect(state.supplies).toHaveLength(0);
  expect(state.players[1]!.pickupShieldUntil).toBeGreaterThan(state.elapsed);
});

it("launches six separate temporary balls above the 16-ball cap and expires only the wave", () => {
  let state = createMatch(4, 6, 3, 4, resolveLevel(100, { powerPickups: [], pickupCount: 0 }));
  state.phase = "playing";
  state.elapsed = 50;
  const options = { ...DEFAULT_OPTIONS, serveTimeout: Infinity, humanSeat: -1 };
  state = stepMatch(state, undefined, options, 0);
  state = stepMatch(state, undefined, options, 0);
  expect(state.balls).toHaveLength(16);
  const originalIds = state.balls.map((ball) => ball.id);
  stage(state, "multiball");
  collectSupply(state, state.balls[0]!, 1000);
  const end = state.elapsed + PICKUP_SECONDS;
  const previous = structuredClone(state);
  state = stepMatch(state, undefined, options);
  expect(previous.balls).toHaveLength(16);
  expect(state.balls).toHaveLength(MAX_LIVE_BALLS);
  const bonus = state.balls.filter((ball) => ball.temporary);
  expect(bonus).toHaveLength(MULTIBALL_BONUS);
  for (const ball of bonus) {
    expect(ball.phase).toBe("active");
    expect(ball.striker).toBe(previous.balls[0]!.seat);
    expect(length(ball.velocity)).toBeCloseTo(state.difficulty!.ballSpeed);
    for (const other of state.balls.filter((b) => b.id < ball.id))
      expect(length(sub(other.position, ball.position))).toBeGreaterThan(ARENA.ballRadius * 2);
  }
  const other = (bonus[0]!.seat + 1) % state.players.length;
  damagePiece(state, bonus[0]!, other, 0);
  expect(bonus[0]).toMatchObject({ temporary: true, phase: "ready", seat: other });
  state.elapsed = end - FIXED_DT;
  state = stepMatch(state, undefined, options);
  expect(state.balls.map((ball) => ball.id)).toEqual(originalIds);
  expect(state.pickups?.multiball).toBeUndefined();
  expect(state.stats.collisionCaps).toBe(0);
});

it("continues normal scheduled arrivals during Multiball and refreshes the bounded wave", () => {
  let state = playing();
  stage(state, "multiball");
  collectSupply(state, state.balls[0]!, 1000);
  const options = { ...DEFAULT_OPTIONS, maxBalls: 4, ballInterval: 3 };
  state = stepMatch(state, undefined, options);
  expect(state.balls).toHaveLength(7);
  state.elapsed = 3;
  stage(state, "multiball");
  collectSupply(state, state.balls[0]!, 1000);
  state = stepMatch(state, undefined, options);
  expect(state.balls).toHaveLength(8);
  expect(state.pickups!.multiball!.until).toBe(10);
  expect(state.balls.filter((ball) => !ball.temporary)).toHaveLength(2);
});

it("stops a temporary ball at its swept expiry without holding up regular balls", () => {
  const state = playing();
  state.players[0]!.pieces[0]!.position = { x: 0, y: 0 };
  state.pickups = {
    multiball: { position: { x: 0, y: 0 }, seat: 1, until: state.elapsed - FIXED_DT / 2 },
  };
  const bonus = { ...active(1, 1, { x: -0.6, y: 0 }, { x: 24, y: 0 }), temporary: true as const };
  const regular = active(0, 1, { x: 1, y: 2 }, { x: 24, y: 0 });
  state.balls = [regular, bonus];
  advance(state);
  expect(state.players[0]!.health[0]).toBe(true);
  expect(bonus.position.x).toBeCloseTo(-0.5);
  expect(regular.position.x).toBeCloseTo(1.2);
});

it("rebounds missed shots on the bat rail, protects capsules behind it, and stops after seven seconds", () => {
  const state = playing();
  stage(state, "shield");
  collectSupply(state, { ...state.balls[0]!, striker: 0 }, 1000);
  const player = state.players[0]!;
  const home = fortress(0, state.arena);
  const angle = home.direction + home.halfAngle * 0.8;
  const direction = unit(angle);
  player.angle = home.direction - home.halfAngle * 0.65;
  const beforeRail = add(home.anchor, scale(direction, SHIELD_RADIUS + ARENA.ballRadius + 0.12));
  state.balls = [active(5, 2, beforeRail, scale(direction, -24))];
  advance(state);
  expect(state.events.at(-1)).toMatchObject({ type: "shield", seat: 0, piece: null, ballId: 5 });
  expect(dot(state.balls[0]!.velocity, direction)).toBeCloseTo(24);
  expect(state.balls[0]!.striker).toBeUndefined();
  player.angle = home.direction;
  const receive = unit(home.direction);
  state.balls = [
    active(6, 2, add(home.anchor, scale(receive, ARENA.railRadius + 0.5)), scale(receive, -24)),
  ];
  advance(state, 0.02);
  expect(state.events.at(-1)).toMatchObject({ type: "paddle", seat: 0, ballId: 6 });
  const until = state.elapsed + PICKUP_SECONDS;
  expect(pickupShieldActive(player, until - 0.0001)).toBe(true);
  expect(containersProtected(player, until)).toBe(false);
  damagePiece(state, state.balls[0]!, 0, 0, undefined, until - 0.01);
  expect(player.health[0]).toBe(true);
  damagePiece(state, state.balls[0]!, 0, 0, undefined, until);
  expect(player.health[0]).toBe(false);
  expect(containersProtected(player, until + 0.01)).toBe(true); // Normal post-hit cover.
});

it("pulls active shots only, rolls off a wall inside the arena, and clears without mutating prior frames", () => {
  let state = playing(2);
  stage(state, "gravity-warp");
  state.balls = [
    active(0, 0, { x: -1.4, y: -1 }, { x: 24, y: 0 }),
    active(1, 0, { x: -1.4, y: -10 }, { x: 24, y: 0 }),
    { ...active(2, 0, { x: 0, y: 0 }, { x: 0, y: 0 }), phase: "ready" },
  ];
  collectSupply(state, state.balls[0]!, 1000);
  state.nextBallId = 3;
  const previous = structuredClone(state);
  const next = stepMatch(state);
  expect(state).toEqual(previous);
  expect(next.balls[0]!.velocity.y).toBeGreaterThan(0);
  expect(length(next.balls[0]!.velocity)).toBeCloseTo(24);
  expect(next.balls[1]!.velocity).toEqual({ x: 24, y: 0 });
  expect(next.balls[2]).toMatchObject({ phase: "ready", velocity: { x: 0, y: 0 } });
  const edge = polygonEdges(state.arena.vertices)[0]!;
  const well = state.pickups!.gravity!;
  well.position = add(
    scale(add(edge.start, edge.end), 0.5),
    scale(edge.normal, GRAVITY_BALL_RADIUS + 0.01),
  );
  well.velocity = scale(edge.normal, -9);
  state = stepMatch(state);
  const bounced = state.pickups!.gravity!;
  expect(dot(bounced.velocity, edge.normal)).toBeCloseTo(9);
  expect(dot(sub(bounced.position, edge.start), edge.normal)).toBeGreaterThan(GRAVITY_BALL_RADIUS);
  state.elapsed = bounced.until - FIXED_DT;
  state = stepMatch(state);
  expect(state.pickups?.gravity).toBeUndefined();
});

it("clears the three effects at victory and starts a clean rematch", () => {
  const state = playing(2, 1);
  for (const kind of ["shield", "multiball", "gravity-warp"] as const) {
    stage(state, kind);
    collectSupply(state, { ...state.balls[0]!, striker: 0 }, 1000);
  }
  state.balls[0]!.striker = 0;
  damagePiece(state, state.balls[0]!, 1, 0);
  expect(state.phase).toBe("finished");
  expect(state.pickups).toBeUndefined();
  expect(state.players[0]!.pickupShieldUntil).toBeUndefined();
  expect(state.balls).toEqual([]);
  expect(playing(2).pickups).toBeUndefined();
});

it.each([2, 4, 6, 16] as const)(
  "separates mixed falling and landed drops in a %i-seat arena",
  (count) => {
    const rules = levelDifficulty(100);
    const state = createMatch(21, count, 3, 79, rules);
    state.phase = "playing";
    const spacing = (3.6 * Math.sqrt(polygonArea(state.arena.vertices))) / 18;
    let overlappingLifetimes = 0;
    for (let step = 0; step < SUPPLIES.cutoff * 8; step++) {
      state.elapsed = step / 8;
      const ids = new Set(state.supplies.map((drop) => drop.id));
      stepSupplies(state, 1 / 8);
      for (const drop of state.supplies.filter((candidate) => !ids.has(candidate.id))) {
        for (const other of state.supplies.filter(
          (existing) => existing.id < drop.id || ids.has(existing.id),
        )) {
          expect(length(sub(drop.position, other.position))).toBeGreaterThanOrEqual(spacing);
          overlappingLifetimes++;
        }
      }
    }
    expect(overlappingLifetimes).toBeGreaterThan(0);
    expect(state.pickups?.nextDrop).toBe(3);
  },
);

it("places a drop in the clearest sampled spot if every candidate is crowded", () => {
  const state = playing();
  state.elapsed = SUPPLIES.first;
  for (const x of [-3, 0, 3])
    for (const y of [-3, 0, 3])
      state.supplies.push({ id: 100 + state.supplies.length, position: { x, y }, age: 0 });
  const otherDrops = [...state.supplies];
  const clearance = (position: Vec2) =>
    Math.min(...otherDrops.map((other) => length(sub(position, other.position))));
  const stream = { rng: state.supplyRng };
  const arenaScale = Math.sqrt(polygonArea(state.arena.vertices)) / 18;
  const expected = Math.max(
    ...Array.from({ length: 32 }, () =>
      clearance(scale(unit(sample(stream) * Math.PI * 2), (1.5 + sample(stream) * 4) * arenaScale)),
    ),
  );
  expect(expected).toBeLessThan(3.6 * arenaScale);
  stepSupplies(state, FIXED_DT);
  expect(clearance(state.supplies.at(-1)!.position)).toBeCloseTo(expected);
  expect(state.supplyRng).toBe(stream.rng);
});
it.each([
  [1, 2],
  [3, 3],
  [8, 4],
  [15, 5],
  [21, 6],
  [100, 6],
])("level %i spreads its bonus wave evenly without replenishing extra balls", (level, count) => {
  const rules = levelDifficulty(level);
  let state = createMatch(4, rules.playerCount, 3, 4, rules);
  state.phase = "playing";
  stage(state, "multiball");
  collectSupply(state, state.balls[0]!, 1000);
  for (let i = 0; i < 2; i++) state = stepMatch(state, undefined, DEFAULT_OPTIONS, 0);
  const wave = state.balls.filter((b) => b.temporary);
  expect(wave).toHaveLength(count);
  expect(length(wave.reduce((sum, b) => add(sum, b.velocity), { x: 0, y: 0 }))).toBeCloseTo(0, 6);
});
