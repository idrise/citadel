import { Group, Mesh, MeshBasicMaterial } from "three";
import { expect, it } from "vite-plus/test";
import { ARENA } from "../simulation/arena";
import { createMatch } from "../simulation/match";
import { SUPPLIES } from "../simulation/supplies";
import type { GameEvent } from "../simulation/types";
import { createEffects } from "./effects";
import { disposeScene } from "./dispose-scene";
import { createBallView } from "./ball-view";
import { SEATS } from "./palette";

const hit: GameEvent = {
  id: 1,
  tick: 0,
  type: "damage",
  position: { x: 0, y: 0 },
  seat: 0,
  piece: 0,
  ballId: 0,
  radius: 0.32,
  returnTo: { x: 1, y: 1 },
};
it.each([
  ["wall", -ARENA.ballRadius * 0.5],
  ["paddle", -ARENA.ballRadius * 0.5],
  ["shield", -ARENA.ballRadius * 0.5],
  ["ball", 0],
  ["damage", hit.radius!],
  ["collection", SUPPLIES.radius],
  ["powerup", SUPPLIES.radius],
] as const)("starts %s sparks at the contact, then spreads and fades them", (type, offset) => {
  const root = new Group(),
    effects = createEffects(root),
    state = createMatch();
  const saved = structuredClone(state);
  const event: GameEvent = {
    ...hit,
    type,
    ...(type === "powerup" ? { power: "shield" } : {}),
    impact: {
      normal: { x: 0, y: -1 },
      incoming: { x: 0, y: 24 },
      outgoing: { x: 0, y: -24 },
      time: 0,
      spin: 0,
    },
  };
  const groups = () => root.children.filter((c) => c.name === "impact-feedback" && c.visible);
  effects.emit(event, false, 10, 2, state);
  effects.update(0, false, state, 10, 2);
  expect(groups()).toHaveLength(1);
  const sparks = groups()[0]!.children.filter(
    (c) => c.name === "impact-spark" && c.visible,
  ) as Mesh<import("three").BufferGeometry, MeshBasicMaterial>[];
  expect(sparks).toHaveLength(2);
  const [left, right] = sparks;
  expect(left!.position.z).toBeCloseTo(-offset);
  expect(right!.position.distanceTo(left!.position)).toBeCloseTo(0);
  expect(left!.material.opacity).toBe(0);
  effects.update(0.035, false, state, 10, 2);
  expect(left!.position.x).toBeLessThan(0);
  expect(right!.position.x).toBeGreaterThan(0);
  const opacity = left!.material.opacity;
  const position = left!.position.clone();
  effects.update(0, false, state, 10, 2);
  expect(left!.position).toEqual(position);
  expect(left!.material.opacity).toBe(opacity);
  effects.update(0.1, false, state, 10, 2);
  expect(left!.material.opacity).toBeLessThan(opacity);
  effects.update(0.1, false, state, 10, 2);
  expect(sparks.every((spark) => !spark.visible || !spark.parent!.visible)).toBe(true);
  expect(groups()).toHaveLength(type === "powerup" ? 1 : 0);
  effects.reset();
  effects.emit(event, true);
  effects.update(0.05, true, state);
  expect(
    groups().some((group) => group.children.some((c) => c.name === "impact-spark" && c.visible)),
  ).toBe(false);
  expect(state).toEqual(saved);
  disposeScene(root);
});
it("tints each active ball and trail with its last striker, while ready balls use the revenge recipient", () => {
  const root = new Group(),
    balls = createBallView(root),
    state = createMatch();
  const ball = state.balls[0]!;
  ball.phase = "active";
  balls.update(state, false, 20, new Map([[ball.id, 2]]));
  const mesh = root.children.find((p) => p.name === "game-ball") as Mesh;
  expect((mesh.material as import("three").MeshStandardMaterial).color.getHex()).toBe(
    SEATS[2]!.colour,
  );
  const tail = root.children.find((p) => p.name === "ball-trail") as Mesh;
  const aura = mesh.getObjectByName("ball-aura") as Mesh<
    import("three").BufferGeometry,
    import("three").ShaderMaterial
  >;
  expect(aura.material.uniforms.colour!.value.getHex()).toBe(SEATS[2]!.colour);
  expect(
    (tail.material as import("three").MeshBasicMaterial).color.clone().multiplyScalar(0.5).getHex(),
  ).toBe(SEATS[2]!.colour);
  ball.phase = "ready";
  ball.seat = 1;
  balls.update(state, false, 20, new Map([[ball.id, 2]]));
  expect((mesh.material as import("three").MeshStandardMaterial).color.getHex()).toBe(
    SEATS[1]!.colour,
  );
  disposeScene(root);
});
it("keeps ball/trail transforms finite with the zero-trail quality budget", () => {
  const root = new Group(),
    balls = createBallView(root),
    state = createMatch();
  state.balls[0]!.phase = "active";
  balls.update(state, false, 0);
  root.traverse((object) => {
    expect(object.scale.toArray().every(Number.isFinite)).toBe(true);
    expect(object.position.toArray().every(Number.isFinite)).toBe(true);
  });
  expect(root.children.some((object) => object.visible)).toBe(true);
  disposeScene(root);
});
it("shows pooled fracture geometry and a revenge arc without advancing while paused", () => {
  const root = new Group(),
    effects = createEffects(root),
    state = createMatch();
  state.balls[0]!.phase = "ready";
  const original = structuredClone(state);
  effects.emit(hit, false);
  effects.update(0.05, false, state);
  const bursts = root.children.filter((child) => child.name === "fracture-burst" && child.visible);
  expect(bursts).toHaveLength(1);
  expect(
    bursts[0]!.children.filter((child) => child.name === "fracture-shard" && child.visible),
  ).toHaveLength(10);
  expect(root.children.some((child) => child.name === "revenge-flourish" && child.visible)).toBe(
    true,
  );
  const shard = bursts[0]!.children.find((child) => child.name === "fracture-shard") as Mesh;
  const before = shard.position.clone();
  effects.update(0, false, state);
  expect(shard.position).toEqual(before);
  effects.update(0, true, state);
  expect(
    bursts[0]!.children.filter((child) => child.name === "fracture-shard" && child.visible),
  ).toHaveLength(3);
  expect(root.children.some((child) => child.name === "revenge-flourish" && child.visible)).toBe(
    false,
  );
  effects.update(1, true, state);
  expect(root.children.some((child) => child.visible)).toBe(false);
  expect(state).toEqual(original);
  disposeScene(root);
});
it("keeps simultaneous same-fortress flourishes separate and cancels a transfer when the real ball leaves", () => {
  const root = new Group(),
    effects = createEffects(root),
    state = createMatch();
  for (let id = 0; id < 8; id++) effects.emit({ ...hit, id }, false);
  effects.update(0, false, state);
  expect(
    root.children.filter((child) => child.name === "fracture-burst" && child.visible),
  ).toHaveLength(8);
  state.balls = [];
  effects.update(0.01, false, state);
  expect(root.children.some((child) => child.name === "revenge-flourish" && child.visible)).toBe(
    false,
  );
  disposeScene(root);
});

it("pools bat sparks and distinct outcome rings, freezes on pause, and suppresses sparks in reduced mode", () => {
  const root = new Group(),
    effects = createEffects(root),
    state = createMatch();
  for (let id = 0; id < 50; id++) effects.emit({ ...hit, id, type: "paddle" }, false, 10, 3, state);
  effects.update(0.05, false, state, 10, 3);
  const impacts = root.children.filter((child) => child.name === "impact-feedback");
  expect(impacts).toHaveLength(16);
  const visible = impacts.find((child) => child.visible)!;
  expect(
    visible.children.filter((child) => child.name === "impact-spark" && child.visible),
  ).toHaveLength(3);
  const spark = visible.children.find((child) => child.name === "impact-spark")!;
  const before = spark.position.clone();
  effects.update(0, false, state);
  expect(spark.position).toEqual(before);
  effects.update(0, true, state);
  expect(visible.children.some((child) => child.name === "impact-spark" && child.visible)).toBe(
    false,
  );
  effects.emit({ ...hit, id: 100, type: "victory" }, true, 3, 0, state);
  effects.update(0, true, state, 3, 0);
  expect(
    impacts.some(
      (group) =>
        group.visible &&
        group.children.some((child) => child.name === "outcome-ring" && child.visible),
    ),
  ).toBe(true);
  disposeScene(root);
});
