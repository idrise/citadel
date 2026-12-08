import { PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from "three";
import { expect, it, vi } from "vite-plus/test";
import { createRewardFeedback } from "./reward-feedback";
import { createTextPixelBursts } from "./text-pixel-bursts";

const bursts = vi.hoisted(() => ({
  showTimed: vi.fn(),
  reset: vi.fn(),
  update: vi.fn(),
  dispose: vi.fn(),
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
