import { Box3, Vector3, type PerspectiveCamera } from "three";
import { expect, it } from "vite-plus/test";
import { ARENA, batHalfAngle, batRadius, createArena, fortress } from "../simulation/arena";
import { beginArenaMorph, stepArenaMorph } from "../simulation/arena-morph";
import type { ArenaShape } from "../simulation/arena-variant";
import { createPieceBodies } from "../simulation/health";
import { createMatch } from "../simulation/match";
import type { MatchState } from "../simulation/types";
import { arcMesh } from "./arc";
import {
  createArenaCamera,
  fitArenaCamera,
  FOREGROUND_PADDING,
  type HorizontalCameraFit,
} from "./camera";
import { createCameraMotion } from "./camera-motion";
import { disposeScene } from "./dispose-scene";
import { updateGameplayFraming } from "./gameplay-framing";
import { CAPSULE_HEIGHT } from "./health-piece";

function fit(
  camera: PerspectiveCamera,
  state: MatchState,
  aspect: number,
  blend = 1,
  horizontalFit?: HorizontalCameraFit,
) {
  const border = aspect < 0.6 ? 1.03 : 1.09;
  const corners = state.arena.vertices.flatMap((p) => [
    new Vector3(p.x * border, -2.73, p.y * border),
    new Vector3(p.x * border, 2.34, p.y * border),
  ]);
  const points: Vector3[] = [];
  updateGameplayFraming(points, state.arena, { state, scales: [], yaw: 0, moving: false });
  const framing = horizontalFit ?? { points, blend, settle: 1 };
  framing.points = points;
  fitArenaCamera(camera, new Box3(), aspect, corners, FOREGROUND_PADDING, framing);
  return corners;
}

function expectCapsulesVisible(camera: PerspectiveCamera, state: MatchState) {
  for (const player of state.players)
    for (const [index, { position, radius }] of player.pieces.entries()) {
      if (!player.health[index]) continue;
      for (const x of [position.x - radius, position.x + radius])
        for (const z of [position.y - radius, position.y + radius])
          for (const y of [0, (CAPSULE_HEIGHT * radius) / ARENA.pieceRadius]) {
            const ndc = new Vector3(x, y, z).project(camera);
            expect(Math.abs(ndc.x)).toBeLessThan(0.98);
            expect(Math.abs(ndc.y)).toBeLessThan(0.98);
          }
    }
}

it.each([2, 4, 6] as const)(
  "makes the %s-seat phone view larger by cropping side walls",
  (count) => {
    const state = createMatch(1, count);
    const camera = createArenaCamera(0, state.arena);
    const motion = createCameraMotion(camera);
    const aspect = 390 / 844;
    motion.layout(aspect);
    for (let frame = 0; frame < 20; frame++) motion.update(0.1, false, 1, 1);
    fit(camera, state, aspect, 0);
    const fullFov = camera.fov;
    fit(camera, state, aspect, 0.5);
    const midwayFov = camera.fov;
    const corners = fit(camera, state, aspect);
    expect(midwayFov).toBeLessThan(fullFov);
    expect(camera.fov).toBeLessThan(midwayFov);
    expect(camera.fov).toBeLessThan(fullFov * 0.93);
    expect(corners.some((p) => Math.abs(p.clone().project(camera).x) > 1)).toBe(true);
    expect(
      corners.every((p) => p.clone().project(camera).y >= 2 * FOREGROUND_PADDING - 1 - 1e-9),
    ).toBe(true);
    expectCapsulesVisible(camera, state);
  },
);

it.each(["classic", "wide", "rounded"] satisfies ArenaShape[])(
  "keeps full capsule formations and the local bat sweep in view on %s boards",
  (shape) => {
    for (const count of [2, 3, 4, 5, 6, 16] as const) {
      const state = createMatch(1, count, 12);
      state.arena = createArena(count, undefined, 0.4, 1, shape);
      for (const player of state.players)
        player.pieces = createPieceBodies(player.id, state.arena, player.health.length);
      const seat = count - 1;
      const home = fortress(seat, state.arena);
      const camera = createArenaCamera(seat, state.arena);
      const motion = createCameraMotion(camera);
      const radius = batRadius(state.arena);
      const halfAngle = batHalfAngle(state.arena);
      const bat = arcMesh(radius, -halfAngle, halfAngle, ARENA.paddleThickness, 0, 0.85);
      bat.geometry.translate(ARENA.railRadius - radius, 0, 0);
      bat.position.set(home.anchor.x, 0.95, home.anchor.y);
      const vertices = bat.geometry.getAttribute("position");
      for (const aspect of [320 / 680, 768 / 1024, 844 / 390]) {
        motion.layout(aspect);
        fit(camera, state, aspect);
        expectCapsulesVisible(camera, state);
        for (const offset of [...home.angleLimits!, 0]) {
          bat.rotation.y = -(home.direction + offset);
          bat.updateMatrixWorld();
          const vertex = new Vector3();
          let extent = 0;
          for (let i = 0; i < vertices.count; i++) {
            vertex.fromBufferAttribute(vertices, i).applyMatrix4(bat.matrixWorld).project(camera);
            extent = Math.max(extent, Math.abs(vertex.x), Math.abs(vertex.y));
          }
          expect(extent).toBeLessThan(1);
        }
      }
      disposeScene(bat);
    }
  },
);

it("keeps live capsules in view from a three-player square to a two-player rectangle", () => {
  const state = createMatch(1, 3);
  const aspect = 390 / 844;
  const camera = createArenaCamera(0, state.arena);
  const motion = createCameraMotion(camera);
  motion.layout(aspect);
  state.players[1]!.health.fill(false);
  state.eliminations.push({ seat: 1, elapsed: state.elapsed });
  beginArenaMorph(state);
  expect(state.morph?.to.count).toBe(2);
  let previousFov: number | undefined;
  do {
    stepArenaMorph(state, 1 / 60);
    const anchor = fortress(0, state.arena).anchor;
    motion.follow(Math.atan2(anchor.x, anchor.y));
    fit(camera, state, aspect);
    expectCapsulesVisible(camera, state);
    if (previousFov !== undefined) expect(Math.abs(camera.fov - previousFov)).toBeLessThan(1);
    previousFov = camera.fov;
  } while (state.morph);
});

it("widens for a capsule near a cropped corner and eases inward after it is destroyed", () => {
  const state = createMatch(1, 4);
  const aspect = 390 / 844;
  const camera = createArenaCamera(0, state.arena);
  createCameraMotion(camera).layout(aspect);
  const framing: HorizontalCameraFit = { points: [], blend: 1, settle: 0.1 };
  fit(camera, state, aspect, 1, framing);
  const usualFov = camera.fov;
  const player = state.players[1]!;
  player.pieces[0]!.position = { x: 9.57, y: 9.57 };
  player.pieces[0]!.radius = 0.32;
  fit(camera, state, aspect, 1, framing);
  const guardedFov = camera.fov;
  expect(guardedFov).toBeGreaterThan(usualFov);
  expectCapsulesVisible(camera, state);
  player.health[0] = false;
  fit(camera, state, aspect);
  const remainingFov = camera.fov;
  fit(camera, state, aspect, 1, framing);
  expect(camera.fov).toBeLessThan(guardedFov);
  expect(camera.fov).toBeGreaterThan(remainingFov);
  for (let i = 0; i < 120; i++) fit(camera, state, aspect, 1, framing);
  expect(camera.fov).toBeCloseTo(remainingFov, 4);
});

it("keeps the full framing in a height-limited landscape view", () => {
  const state = createMatch(1, 4);
  const camera = createArenaCamera(0, state.arena);
  const aspect = 844 / 390;
  fit(camera, state, aspect, 0);
  const original = camera.projectionMatrix.clone();
  fit(camera, state, aspect);
  expect(camera.projectionMatrix.equals(original)).toBe(true);
});
