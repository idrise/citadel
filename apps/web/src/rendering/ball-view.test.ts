import { Box3, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from "three";
import { expect, it } from "vite-plus/test";
import { FIXED_DT } from "../simulation/arena";
import { createMatch } from "../simulation/match";
import { MAX_BALLS, MAX_LIVE_BALLS, MULTIBALL_BONUS } from "../simulation/arena-tuning";
import { expirePickups } from "../simulation/pickup-effects";
import { createBallView, BALL_APPEAR_SECONDS, BALL_DEPARTURE_SECONDS } from "./ball-view";
import { disposeScene } from "./dispose-scene";
import { createArenaCamera, fitArenaCamera, FOREGROUND_PADDING } from "./camera";
import { createCameraMotion } from "./camera-motion";

it("clears departing balls out of the camera before recycling, including portrait and sixteen-seat arenas", () => {
  for (const count of [2, 4, 6, 16] as const)
    for (const aspect of [390 / 844, 1280 / 900, 844 / 390]) {
      const root = new Group(),
        view = createBallView(root),
        state = createMatch(2, count);
      state.phase = "playing";
      const template = state.balls[0]!;
      state.balls = state.arena.vertices.map((position, id) => ({
        ...template,
        id,
        phase: "active" as const,
        position: { ...position },
      }));
      const camera = createArenaCamera(0, state.arena);
      createCameraMotion(camera).layout(aspect);
      const corners = state.arena.vertices.flatMap((p) => [
        new Vector3(p.x * 1.09, -2.73, p.y * 1.09),
        new Vector3(p.x * 1.09, 2.34, p.y * 1.09),
      ]);
      fitArenaCamera(
        camera,
        new Box3().setFromPoints(corners),
        aspect,
        corners,
        FOREGROUND_PADDING,
      );
      view.update(state, false, 0, undefined, false, "low", 0.2);
      view.depart();
      for (let frame = 0; frame < 79; frame++)
        view.update(state, false, 0, undefined, true, "low", 0.01);
      const balls = root.children.filter((p) => p.name === "game-ball" && p.visible);
      expect(balls.length).toBe(state.balls.length);
      for (const ball of balls) {
        const point = ball.position.clone().project(camera);
        expect(Math.abs(point.x) > 1 || Math.abs(point.y) > 1 || point.z < -1 || point.z > 1).toBe(
          true,
        );
      }
      disposeScene(root);
    }
});

function fixture() {
  const root = new Group(),
    view = createBallView(root),
    state = createMatch(2026);
  state.phase = "playing";
  state.balls[0]!.phase = "active";
  state.balls[0]!.spin = 0.6;
  for (let frame = 0; frame < 20; frame++) {
    state.tick++;
    state.balls[0]!.position.x += 0.1;
    view.update(state, false, 20, new Map([[0, 2]]), false, "high", 1 / 60);
  }
  const ball = root.children.find((p) => p.name === "game-ball" && p.visible) as Mesh;
  return { root, view, state, ball };
}

it("launches departing balls from their visible poses, preserving colours, spin and trails across a tick-zero reset", () => {
  const { root, view, state, ball } = fixture();
  const start = ball.position.clone(),
    colour = (ball.material as MeshStandardMaterial).color.clone();
  const trail = root.children.find((p) => p.name === "ball-trail" && p.visible) as InstancedMesh;
  const matrices = Array.from(trail.instanceMatrix.array),
    spin = root.children.find((p) => p.name === "ball-spin" && p.visible)!;
  const spinPose = spin.position.clone(),
    saved = structuredClone(state),
    count = root.children.length;
  const opening = createMatch(4),
    savedOpening = structuredClone(opening);
  view.depart();
  view.update(opening, false, 20, undefined, true, "high", 0);
  expect(ball.position).toEqual(start);
  expect(spin.position).toEqual(spinPose);
  expect((ball.material as MeshStandardMaterial).color).toEqual(colour);
  expect(Array.from(trail.instanceMatrix.array)).toEqual(matrices);
  view.update(opening, false, 20, undefined, true, "high", 0.1);
  expect(ball.position.y).toBeGreaterThan(start.y);
  expect(ball.position.x).toBe(start.x);
  expect(ball.position.z).toBe(start.z);
  expect(spin.position.y).toBe(ball.position.y);
  const frozen = ball.position.clone();
  view.depart(); // A second retarget must not restart the already visible flight.
  view.update(opening, false, 20, undefined, true, "high", 0);
  expect(ball.position).toEqual(frozen);
  for (let frame = 0; frame < Math.ceil(BALL_DEPARTURE_SECONDS / 0.05) + 1; frame++)
    view.update(opening, false, 20, undefined, true, "high", 0.05);
  expect(root.children.filter((p) => p.name === "game-ball").every((p) => !p.visible)).toBe(true);
  expect(root.children.filter((p) => p.name === "ball-spin").every((p) => !p.visible)).toBe(true);
  expect(root.children.length).toBe(count);
  expect(state).toEqual(saved);
  expect(opening).toEqual(savedOpening);
  disposeScene(root);
});

it("grows incoming balls and ready halos smoothly from zero, and freezes their reveal at zero dt", () => {
  const root = new Group(),
    view = createBallView(root),
    state = createMatch(3);
  view.update(state, false, 20, undefined, true, "high", 0);
  state.phase = "playing";
  view.update(state, false, 20, undefined, false, "high", 0);
  const ball = root.children.find((p) => p.name === "game-ball" && p.visible) as Mesh;
  const halos = root.getObjectByName("ready-ball-halos") as InstancedMesh;
  const matrix = new Matrix4();
  halos.getMatrixAt(0, matrix);
  expect(ball.scale.x).toBe(0);
  expect(matrix.elements[0]).toBe(0);
  view.update(state, false, 20, undefined, false, "high", BALL_APPEAR_SECONDS / 2);
  expect(ball.scale.x).toBeCloseTo(0.5);
  view.update(state, false, 20, undefined, false, "high", 0);
  expect(ball.scale.x).toBeCloseTo(0.5);
  view.update(state, false, 20, undefined, false, "high", BALL_APPEAR_SECONDS / 2);
  expect(ball.scale.x).toBe(1);
  disposeScene(root);
});

it("retires balls smoothly at victory and avoids large flight motion in reduced effects", () => {
  const { root, view, state, ball } = fixture();
  const start = ball.position.clone();
  state.phase = "finished";
  state.balls = [];
  view.update(state, false, 20, undefined, false, "high", 0);
  expect(ball.visible).toBe(true);
  expect(ball.position).toEqual(start);
  view.update(state, true, 20, undefined, false, "high", 0.06);
  expect(ball.position).toEqual(start);
  expect(ball.scale.x).toBeCloseTo(0.5);
  view.update(state, true, 20, undefined, false, "high", 0.06);
  expect(ball.visible).toBe(false);
  disposeScene(root);
});

it("lifts expired bonus balls from their rendered positions while later regular balls keep moving", () => {
  const { root, view, state } = fixture();
  const normal = state.balls[0]!;
  const bonus = {
    ...normal,
    id: 1,
    temporary: true as const,
    phase: "ready" as const,
    position: { x: 0, y: 1 },
  };
  const later = { ...normal, id: 2, position: { x: 3, y: 1 } };
  state.balls = [normal, bonus, later];
  state.tick++;
  view.update(state, false, 20, undefined, false, "high", BALL_APPEAR_SECONDS);
  const at = (x: number) =>
    root.children.find(
      (object) => object.name === "game-ball" && object.visible && object.position.x === x,
    )!;
  const lift = at(bonus.position.x);
  const keep = at(later.position.x);
  const origin = lift.position.clone();

  state.balls = [normal, { ...later, position: { x: 3.5, y: 2 } }];
  state.tick++;
  view.update(state, false, 20, undefined, false, "high", 0.08);
  expect(lift.visible).toBe(true);
  expect(lift.position.x).toBe(origin.x);
  expect(lift.position.z).toBe(origin.z);
  expect(lift.position.y).toBeGreaterThan(origin.y);
  expect(keep.position.toArray()).toEqual([3.5, 0.58, 2]);
  expect(keep.scale.x).toBe(1);
  const height = lift.position.y;
  view.update(state, false, 20, undefined, false, "high", 0);
  expect(lift.position.y).toBe(height);

  for (let frame = 0; frame < 10; frame++)
    view.update(state, false, 20, undefined, false, "high", 0.1);
  expect(lift.visible).toBe(false);
  expect(keep.visible).toBe(true);
  expect(state.balls.map((ball) => ball.id)).toEqual([0, 2]);
  disposeScene(root);
});

it.each([
  { reduced: false, spacing: 0.045 },
  { reduced: true, spacing: 0.02 },
])("staggers an expired wave with reduced effects set to $reduced", ({ reduced, spacing }) => {
  const { root, view, state } = fixture();
  const regular = state.balls[0]!;
  const bonus = Array.from({ length: MULTIBALL_BONUS }, (_, index) => ({
    ...regular,
    id: index + 1,
    temporary: true as const,
    position: { x: index + 1, y: 2 },
  }));
  state.balls = [regular, ...bonus];
  state.pickups = { multiball: { position: { x: 0, y: 0 }, seat: 0, until: 7 } };
  state.tick++;
  view.update(state, reduced, 20, undefined, false, "high", BALL_APPEAR_SECONDS);
  const wave = bonus.map((ball) =>
    root.children.find(
      (node) => node.name === "game-ball" && node.visible && node.position.x === ball.position.x,
    )!,
  );
  const poses = wave.map((ball) => ball.position.clone());
  const moved = (index: number) =>
    reduced ? wave[index]!.scale.x < 1 : wave[index]!.position.y > poses[index]!.y;

  state.elapsed = 7;
  expirePickups(state, state.elapsed);
  expect(state.balls).toEqual([regular]);
  state.tick++;
  view.update(state, reduced, 20, undefined, false, "high", 0);
  expect(wave.map((ball) => ball.position)).toEqual(poses);
  expect(wave.map((_, index) => moved(index))).toEqual(bonus.map(() => false));

  for (let frame = 1; frame * FIXED_DT <= spacing * MULTIBALL_BONUS; frame++) {
    view.update(state, reduced, 20, undefined, false, "high", FIXED_DT);
    const time = frame * FIXED_DT;
    const launched = wave.map((_, index) => moved(index));
    expect(launched).toEqual(bonus.map((_, index) => time - index * spacing > 1e-8));
    view.update(state, reduced, 20, undefined, false, "high", 0);
    expect(wave.map((_, index) => moved(index))).toEqual(launched);
  }
  if (reduced) expect(wave.map((ball) => ball.position)).toEqual(poses);
  for (let frame = 0; frame < 9; frame++)
    view.update(state, reduced, 20, undefined, false, "high", 0.1);
  expect(wave.every((ball) => !ball.visible)).toBe(true);
  expect(state.balls).toEqual([regular]);
  disposeScene(root);
});

it("shows a replacement Multiball at full pressure while the expired wave exits", () => {
  const root = new Group();
  const view = createBallView(root);
  const state = createMatch(3);
  state.phase = "playing";
  const template = state.balls[0]!;
  const ball = (id: number) => ({
    ...template,
    id,
    phase: "active" as const,
    position: { x: id, y: 0 },
    ...(id >= MAX_BALLS ? { temporary: true as const } : {}),
  });
  const visible = () => root.children.filter((p) => p.name === "game-ball" && p.visible);
  state.balls = Array.from({ length: MAX_LIVE_BALLS }, (_, id) => ball(id));
  view.update(state, false, 0, undefined, false, "high", BALL_APPEAR_SECONDS);
  const regular = visible().find((mesh) => mesh.position.x === 0)!;
  state.balls = [
    ...state.balls.slice(0, MAX_BALLS),
    ...Array.from({ length: MULTIBALL_BONUS }, (_, index) => ball(MAX_LIVE_BALLS + index)),
  ];
  state.tick++;
  view.update(state, false, 0, undefined, false, "high", 0.08);
  expect(visible()).toHaveLength(MAX_LIVE_BALLS + MULTIBALL_BONUS);
  expect(visible().filter((mesh) => mesh.position.y > 0.58)).toHaveLength(2);
  expect(regular.position.y).toBe(0.58);
  expect(regular.scale.x).toBe(1);
  for (let frame = 0; frame < 10; frame++)
    view.update(state, false, 0, undefined, false, "high", 0.1);
  expect(visible()).toHaveLength(MAX_LIVE_BALLS);
  expect(visible().every((mesh) => mesh.position.y === 0.58)).toBe(true);
  disposeScene(root);
});
it("joins sparse trail samples at their midpoints and follows diagonal flight", () => {
  const root = new Group(),
    view = createBallView(root),
    state = createMatch();
  state.phase = "playing";
  const ball = state.balls[0]!;
  Object.assign(ball, { phase: "active", position: { x: 0, y: 0 }, velocity: { x: 24, y: 12 } });
  view.update(state, false, 3);
  state.tick += 6;
  ball.position = { x: 1.2, y: 0.6 };
  view.update(state, false, 3);
  const trail = root.children.find((m) => m.name === "ball-trail" && m.visible) as InstancedMesh;
  const mat = new Matrix4();
  trail.getMatrixAt(1, mat);
  expect(mat.elements[12]).toBeCloseTo(0.9);
  expect(mat.elements[14]).toBeCloseTo(0.45);
  expect(mat.elements[2]! / mat.elements[0]!).toBeCloseTo(0.5);
  expect(new Vector3().setFromMatrixScale(mat).x).toBeGreaterThan(mat.elements[5]!);
  disposeScene(root);
});
