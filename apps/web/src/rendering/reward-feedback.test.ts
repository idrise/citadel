import { PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from "three";
import { expect, it, vi } from "vite-plus/test";
import { createRoundObserver } from "../session/round-observer";
import { ARENA, fortress, railPosition } from "../simulation/arena";
import { createMatch } from "../simulation/match";
import type { GameEvent } from "../simulation/types";
import { createRewardFeedback } from "./reward-feedback";
import { SEATS } from "./palette";
import { createTextPixelBursts } from "./text-pixel-bursts";

const bursts = vi.hoisted(() => ({
  showTimed: vi.fn(),
  reset: vi.fn(),
  update: vi.fn(),
  dispose: vi.fn(),
  emit: vi.fn(),
  spriteWidth: vi.fn(() => 111),
}));
vi.mock("./text-pixel-bursts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./text-pixel-bursts")>()),
  createTextPixelBursts: vi.fn(() => bursts),
}));

it("preloads all four opening sprites and centres the cue through a lens shift", () => {
  const renderer = {} as WebGLRenderer;
  const scene = new Scene();
  const rewards = createRewardFeedback(renderer, scene);
  expect(createTextPixelBursts).toHaveBeenCalledWith(renderer, scene, [
    "SAVE!",
    "NICE!",
    "+1",
    "3",
    "2",
    "1",
    "GO!",
    "YOU WIN",
  ]);
  const menu = { mode: "level" as const, count: 4, elapsed: 0, reduced: false };
  for (const [width, height] of [
    [1280, 900],
    [390, 844],
  ] as const) {
    const camera = new PerspectiveCamera(44, width / height, 0.1, 200);
    camera.setViewOffset(width, height, -35, 25, width, height);
    camera.position.set(4, 16, 25);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    rewards.showRoundCue(
      { phase: "countdown", countdown: 2.7, elapsed: 0 },
      menu,
      camera,
      width,
      height,
    );
    const frame = bursts.showTimed.mock.lastCall?.[0];
    expect(frame).toMatchObject({ text: "3", motion: "countdown", still: false });
    const projected = (frame.position as Vector3).clone().project(camera);
    expect(projected.x).toBeCloseTo(0, 8);
    expect(projected.y).toBeCloseTo(0, 8);
  }
});

it("arms GO only for a live briefing, hides the cue behind pause and resets between attempts", () => {
  const camera = new PerspectiveCamera();
  const rewards = createRewardFeedback({} as WebGLRenderer, new Scene());
  const start = { phase: "playing" as const, countdown: 0, elapsed: 0 };
  const menu = { mode: "hidden" as const, count: 4, elapsed: 0, reduced: true };
  rewards.showRoundCue(start, menu, camera, 1280, 900);
  expect(bursts.showTimed).toHaveBeenLastCalledWith(null);
  const intro = { phase: "countdown" as const, countdown: 0.7, elapsed: 0 };
  rewards.showRoundCue(intro, { ...menu, mode: "level" }, camera, 1280, 900);
  expect(bursts.showTimed).toHaveBeenLastCalledWith(
    expect.objectContaining({ text: "1", still: true }),
  );
  expect(bursts.showTimed.mock.lastCall?.[0].age).toBeCloseTo(0.3);
  rewards.showRoundCue(intro, menu, camera, 1280, 900);
  expect(bursts.showTimed).toHaveBeenLastCalledWith(null);
  rewards.showRoundCue(start, menu, camera, 1280, 900);
  expect(bursts.showTimed).toHaveBeenLastCalledWith(
    expect.objectContaining({ text: "GO!", age: 0, still: true }),
  );
  rewards.reset();
  rewards.showRoundCue(start, menu, camera, 1280, 900);
  expect(bursts.showTimed).toHaveBeenLastCalledWith(null);
});

it("renders the victory sprite only on a win before the stationary result", () => {
  const camera = new PerspectiveCamera(44, 1280 / 900);
  const rewards = createRewardFeedback({} as WebGLRenderer, new Scene());
  const state = { phase: "finished" as const, countdown: 0, elapsed: 40 };
  const menu = { mode: "victory" as const, count: 4, elapsed: 0.8, reduced: false };
  rewards.showRoundCue(state, menu, camera, 1280, 900);
  expect(bursts.showTimed).toHaveBeenLastCalledWith(
    expect.objectContaining({ text: "YOU WIN", age: 0.8, motion: "victory" }),
  );
  const anchor = (bursts.showTimed.mock.lastCall![0].position as Vector3).clone();
  expect(-anchor.z).toBeLessThan(11);
  camera.aspect = 390 / 844;
  camera.updateProjectionMatrix();
  rewards.showRoundCue(state, menu, camera, 390, 844);
  const phoneAnchor = bursts.showTimed.mock.lastCall?.[0].position as Vector3;
  expect(-phoneAnchor.z).toBeGreaterThan(-anchor.z);
  for (const change of [{ reduced: true }, { elapsed: 2 }, { mode: "defeat" as const }]) {
    rewards.showRoundCue(state, { ...menu, ...change }, camera, 1280, 900);
    expect(bursts.showTimed).toHaveBeenLastCalledWith(null);
  }
});

it("keeps the save's clearance with the live bat after the deflection", () => {
  const rewards = createRewardFeedback({} as WebGLRenderer, new Scene());
  const state = createMatch(12, 4);
  const player = state.players[0]!;
  const home = fortress(player.id, state.arena);
  rewards.impact(
    {
      id: 0,
      tick: 1,
      type: "paddle",
      seat: player.id,
      piece: null,
      position: home.anchor,
      savedPiece: 0,
    },
    player.id,
    state,
    false,
  );
  const reward = bursts.emit.mock.lastCall!;
  expect(reward[0]).toBe("SAVE!");
  const { clearance, opacity } = reward[4];
  expect(opacity).toBeLessThan(1);

  rewards.update(0.3, false, state, player.id);
  const sharedCentre = clearance.centre as Vector3;
  const original = sharedCentre.clone();
  const distance = Math.hypot(original.x - home.anchor.x, original.z - home.anchor.y);
  expect(clearance.radii.x).toBeGreaterThan(0);
  player.angle += 0.3;
  rewards.update(0.1, false, state, player.id);
  expect(sharedCentre.distanceTo(original)).toBeGreaterThan(1);
  expect(sharedCentre.x).toBeCloseTo(home.anchor.x + Math.cos(player.angle) * distance);
  expect(sharedCentre.z).toBeCloseTo(home.anchor.y + Math.sin(player.angle) * distance);

  player.health.fill(false);
  rewards.update(0.1, false, state, player.id);
  expect(clearance.radii.toArray()).toEqual([0, 0]);
});

it.each([false, true])(
  "uses the SAVE! treatment for player-credited rival capsule losses (reduced effects %s)",
  (reduced) => {
    const rewards = createRewardFeedback({} as WebGLRenderer, new Scene());
    const human = 2;
    const state = createMatch();
    const { arena } = state;
    const direction = fortress(human, arena).direction;
    const angle = direction + 0.1;
    state.players[human]!.angle = angle;
    const observer = createRoundObserver(4);
    const base = { tick: 1, piece: null, position: { x: 2, y: 5 }, ballId: 0 };
    const events: GameEvent[] = [
      { ...base, id: 0, type: "paddle", seat: human },
      { ...base, id: 1, type: "wall", seat: -1 },
      { ...base, id: 2, type: "shield", seat: 1, piece: 0 },
      { ...base, id: 3, type: "damage", seat: 1, piece: 0 },
      { ...base, id: 4, type: "elimination", seat: 1 },
      { ...base, id: 5, type: "damage", seat: human, piece: 0 },
      { ...base, id: 6, type: "paddle", seat: 3 },
      { ...base, id: 7, type: "damage", seat: 0, piece: 0 },
      { ...base, id: 8, type: "damage", seat: 0, piece: 1, ballId: 1 },
    ];
    bursts.emit.mockClear();
    for (const event of observer.observe(events)) rewards.impact(event, human, state, reduced);
    const contact = railPosition(
      human,
      angle,
      ARENA.railRadius + ARENA.paddleThickness / 2 + ARENA.ballRadius,
      arena,
    );
    const saved = {
      ...base,
      id: 9,
      type: "paddle" as const,
      seat: human,
      position: contact,
      savedPiece: 0,
    };
    if (reduced) {
      rewards.impact(saved, human, state, reduced);
      expect(bursts.emit).not.toHaveBeenCalled();
      return;
    }
    expect(bursts.emit).toHaveBeenCalledExactlyOnceWith(
      "NICE!",
      new Vector3(
        contact.x + Math.cos(direction) * 1.1,
        2.75,
        contact.y + Math.sin(direction) * 1.1,
      ),
      SEATS[human]!.colour,
      "rush",
      expect.objectContaining({ opacity: 0.56, clearance: expect.any(Object) }),
    );
    const [, anchor, ...appearance] = bursts.emit.mock.lastCall!;
    const expectedAnchor = (anchor as Vector3).clone();
    rewards.impact(saved, human, state, reduced);
    expect(bursts.emit).toHaveBeenLastCalledWith("SAVE!", expectedAnchor, ...appearance);
    expect(bursts.emit.mock.lastCall![4]).toBe(appearance[2]);
  },
);
