import { expect, it } from "vite-plus/test";
import { ARENA, FIXED_DT, fortress, railPosition } from "./arena";
import { advanceBalls } from "./balls";
import { createMatch } from "./match";
import { SUPPLIES } from "./supplies";
import { DEFAULT_OPTIONS, type MatchState } from "./types";
import { add, scale, unit } from "./vector";

function shot() {
  const state = createMatch();
  state.phase = "playing";
  state.elapsed = 10;
  const home = fortress(0, state.arena);
  Object.assign(state.balls[0]!, {
    phase: "active",
    striker: 1,
    position: railPosition(0, home.direction, ARENA.railRadius + 0.08, state.arena),
    velocity: scale(unit(home.direction), -24),
  });
  state.players[0]!.angle = home.direction + 0.4;
  return { state, home, ball: state.balls[0]!, player: state.players[0]! };
}

function advance(state: MatchState, turn = -0.13, humanSeat = 0) {
  const angles = state.players.map((p) => p.angle);
  const pieces = state.players.map((p) => p.pieces.map((b) => b.position));
  state.players[0]!.angle += turn;
  state.elapsed += FIXED_DT;
  advanceBalls(state, state.balls, angles, FIXED_DT, { ...DEFAULT_OPTIONS, humanSeat }, pieces);
  return state.events.find((event) => event.type === "paddle");
}

it("credits the capsule an actively moved bat saves without changing the return", () => {
  const { state, player } = shot();
  const control = structuredClone(state);
  const held = structuredClone(state);
  const contact = advance(state);
  const botContact = advance(control, -0.13, -1);
  expect(contact).toMatchObject({ type: "paddle", seat: 0, piece: null, savedPiece: 1 });
  expect(botContact).not.toHaveProperty("savedPiece");
  const { savedPiece, ...ordinaryReturn } = contact!;
  expect(savedPiece).toBe(1);
  expect(ordinaryReturn).toEqual(botContact);
  expect(state.balls).toEqual(control.balls);
  expect(state.rng).toBe(control.rng);
  expect(state.stats).toEqual({ paddleHits: 1, damage: 0, collisionCaps: 0 });
  expect(player.health).toEqual([true, true, true]);
  for (let tick = 0; tick < 12 && !held.stats.damage; tick++) advance(held, 0);
  expect(held.events).toEqual([expect.objectContaining({ type: "damage", seat: 0, piece: 1 })]);
});

it.each([0, 0.02])(
  "gives an already covered shot an ordinary return with bat movement %s",
  (turn) => {
    const { state, player, home, ball } = shot();
    player.angle = home.direction;
    player.swipe = { velocity: 3, remaining: 0.05 };
    ball.position = railPosition(0, home.direction, ARENA.railRadius + 0.4, state.arena);
    const contact = advance(state, turn);
    expect(contact).toMatchObject({ type: "paddle", seat: 0 });
    expect(contact).not.toHaveProperty("savedPiece");
  },
);

it.each(["gap", "shield", "supply", "ball", "outgoing", "wall"] as const)(
  "does not credit a %s return",
  (kind) => {
    const { state, player, home, ball } = shot();
    if (kind === "gap") player.health[1] = false;
    if (kind === "shield") player.protectedUntil = state.elapsed + 1;
    const blocker = railPosition(0, home.direction, ARENA.railRadius - 0.85, state.arena);
    if (kind === "supply") state.supplies.push({ id: 0, position: blocker, age: SUPPLIES.fall });
    if (kind === "ball")
      state.balls.push({ ...ball, id: 1, position: blocker, velocity: { x: 0, y: 0 } });
    if (kind === "outgoing") {
      ball.position = railPosition(0, home.direction, ARENA.railRadius - 0.53, state.arena);
      ball.velocity = scale(ball.velocity, -1);
    }
    if (kind === "wall")
      player.pieces.forEach((body) => {
        body.position = add(home.anchor, scale(unit(home.direction), -1));
      });
    const contact = advance(state);
    expect(contact).toMatchObject({ type: "paddle", seat: 0 });
    expect(contact).not.toHaveProperty("savedPiece");
  },
);

it("uses the incoming curve to save a capsule outside the straight path", () => {
  const { state, player, home, ball } = shot();
  const sideways = unit(home.direction + Math.PI / 2);
  player.health = [false, true, false];
  player.pieces[1]!.position = add(player.pieces[1]!.position, scale(sideways, -0.53));
  const straight = structuredClone(state);
  ball.spin = 1.8;
  expect(advance(straight)).not.toHaveProperty("savedPiece");
  expect(advance(state)?.savedPiece).toBe(1);
});

it("credits a capsule whose protection expires before the shot would arrive", () => {
  const { state, player } = shot();
  player.protectedUntil = state.elapsed + 0.02;
  expect(advance(state)?.savedPiece).toBe(1);
});
