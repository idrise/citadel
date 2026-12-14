import { Box3, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from "three";
import { expect, it } from "vite-plus/test";
import { fortress } from "../simulation/arena";
import { MAX_LIVE_BALLS } from "../simulation/arena-tuning";
import { createMatch } from "../simulation/match";
import { SHIELD_RADIUS } from "../simulation/pickup-shield";
import { collectSupply, SUPPLIES } from "../simulation/supplies";
import type { PowerPickup } from "../simulation/types";
import { createArenaView } from "./arena-view";
import { disposeScene } from "./dispose-scene";
import { protectionPulse } from "./health-protection";
import { HEX_GRID } from "./hex-grid";

const options = { humanSeat: 0, preview: false, slowdown: false, reducedEffects: false };

it("renders distinct falling silhouettes through the shared supply view", () => {
  const state = createMatch();
  const view = createArenaView(0, state.arena);
  state.phase = "playing";
  const kinds = ["multiball", "shield", "gravity-warp"] as const;
  state.supplies = [
    ...kinds.map((kind, id) => ({ id, kind, age: 0.4, position: { x: id * 2, y: 0 } })),
    { id: 3, age: 0.4, position: { x: 6, y: 0 } },
  ];
  view.update(state, 0, options);
  const groups = view.root.children.filter((object) => object.name === "supply-drop");
  const find = (kind: PowerPickup, index: number) =>
    groups[index]!.getObjectByName(`pickup-${kind}`)!;
  kinds.forEach((kind, id) => {
    expect(groups[id]!.visible).toBe(true);
    expect(groups[id]!.position.x).toBe(id * 2);
    expect(find(kind, id).visible).toBe(true);
    expect(find(kind, id).position.y).toBeGreaterThan(2);
    for (const other of kinds.filter((name) => name !== kind))
      expect(find(other, id).visible).toBe(false);
  });
  expect(find("multiball", 0).children).toHaveLength(5);
  view.update(state, 0, { ...options, reducedEffects: true });
  const cylinder = new Box3().setFromObject(groups[3]!.children[0]!).getSize(new Vector3());
  for (const [index, kind] of kinds.entries()) {
    const icon = find(kind, index);
    expect(icon.position.y).toBe(0);
    const silhouette = new Box3().setFromObject(icon).getSize(new Vector3());
    expect(silhouette.x).toBeGreaterThanOrEqual(cylinder.x);
    expect(silhouette.y).toBeGreaterThan(cylinder.y * 0.6);
  }
  const shield = find("shield", 1);
  const home = fortress(0, state.arena);
  expect(shield.rotation.y).toBeCloseTo(Math.atan2(home.anchor.x, home.anchor.y));
  view.dispose();
  disposeScene(view.root);
});

it("places a steady shield on the live rail and shows the moving gravity well through the grid alone", () => {
  const state = createMatch();
  const view = createArenaView(0, state.arena);
  state.phase = "playing";
  state.elapsed = 5;
  for (const [id, kind] of (["shield", "gravity-warp"] as const).entries()) {
    state.supplies.push({ id, kind, age: SUPPLIES.fall, position: { x: 1, y: -2 } });
    collectSupply(state, { ...state.balls[0]!, striker: 0 }, id);
  }
  view.update(state, 0.05, options);
  expect(protectionPulse(state.players[0]!, state.elapsed, false)).toBe(0);
  const arc = view.root.getObjectByName("pickup-shield-arc-0") as Mesh<
    PlaneGeometry,
    ShaderMaterial
  >;
  const grid = view.root.getObjectByName("gravity-deformed-grid") as Mesh<never, ShaderMaterial>;
  const home = fortress(0, state.arena);
  expect(arc.visible).toBe(true);
  expect(arc.position.toArray()).toEqual([home.anchor.x, 0, home.anchor.y]);
  const arcPositions = arc.geometry.getAttribute("position");
  expect(arcPositions.getX(0)).toBeCloseTo(Math.cos(home.halfAngle) * SHIELD_RADIUS);
  expect(arcPositions.getZ(0)).toBeCloseTo(-Math.sin(home.halfAngle) * SHIELD_RADIUS);
  expect(arc.material.uniforms.time!.value).toBe(5);
  expect(grid.visible).toBe(true);
  expect(view.root.getObjectByName("gravity-well")).toBeUndefined();
  expect(grid.material.uniforms.centre!.value.toArray()).toEqual([1, -2]);
  const well = state.pickups!.gravity!;
  expect(grid.scale.toArray()).toEqual([well.radius, 1, well.radius]);
  expect(grid.material.uniforms.radius!.value).toBe(well.radius);
  const court = view.root.getObjectByName("induction-court") as Mesh<never, ShaderMaterial>;
  expect(grid.material.fragmentShader).toContain(HEX_GRID);
  expect(court.material.fragmentShader).toContain(HEX_GRID);
  const opening = grid.material.uniforms.opacity!.value;
  expect(opening).toBeGreaterThan(0);
  expect(opening).toBeLessThan(0.5);
  view.update(state, 0, options);
  expect(grid.material.uniforms.opacity!.value).toBe(opening);
  view.update(state, 0.14, options);
  expect(grid.material.uniforms.opacity!.value).toBe(1);
  const depth = grid.material.uniforms.depth!.value as number;
  expect(depth).toBeGreaterThan(2);

  well.position = { x: -1, y: 3 };
  well.radius *= 1.5;
  view.update(state, 0, { ...options, reducedEffects: true });
  expect(arc.material.uniforms.time!.value).toBe(0);
  expect(grid.position.toArray()).toEqual([-1, 0, 3]);
  expect(grid.material.uniforms.centre!.value.toArray()).toEqual([-1, 3]);
  expect(grid.scale.x).toBe(well.radius);
  expect(grid.material.uniforms.depth!.value).toBeCloseTo(depth * 1.5);
  state.elapsed = 12;
  view.update(state, 0, options);
  expect([arc.visible, grid.visible]).toEqual([true, true]);
  const lastDepth = grid.material.uniforms.depth!.value as number;
  view.update(state, 0.12, options);
  expect([arc.visible, grid.visible]).toEqual([true, true]);
  expect(arc.material.uniforms.opacity!.value).toBeCloseTo(0.5);
  expect(grid.material.uniforms.opacity!.value).toBeCloseTo(0.5);
  expect(grid.material.uniforms.depth!.value).toBeCloseTo(lastDepth * 0.5);
  expect(grid.position.toArray()).toEqual([-1, 0, 3]);
  view.update(state, 0.12, options);
  expect([arc.visible, grid.visible]).toEqual([false, false]);
  view.dispose();
  disposeScene(view.root);
});

it("has enough ball views for a full late-game Multiball wave", () => {
  const state = createMatch();
  state.phase = "playing";
  state.balls = Array.from({ length: MAX_LIVE_BALLS }, (_, id) => ({
    ...state.balls[0]!,
    id,
    phase: "active",
    position: { x: id % 5, y: Math.floor(id / 5) },
  }));
  const view = createArenaView(0, state.arena);
  view.update(state, 0.2, options);
  expect(
    view.root.children.filter((object) => object.name === "game-ball" && object.visible),
  ).toHaveLength(MAX_LIVE_BALLS);
  view.dispose();
  disposeScene(view.root);
});

it.each([false, true])(
  "fades an interrupted warp from its current pose through round exit (reduced %s)",
  (reducedEffects) => {
    const state = createMatch();
    const view = createArenaView(0, state.arena);
    state.phase = "playing";
    state.supplies.push({ id: 1, kind: "gravity-warp", age: 2, position: { x: 2, y: 1 } });
    collectSupply(state, state.balls[0]!, 1);
    const grid = view.root.getObjectByName("gravity-deformed-grid") as Mesh<never, ShaderMaterial>;
    const { depth, opacity } = grid.material.uniforms;
    const config = { ...options, reducedEffects };
    view.update(state, 0.07, config);
    const height = depth!.value,
      alpha = opacity!.value;
    expect(height).toBeGreaterThan(0);
    expect(alpha).toBeGreaterThan(0);
    expect(alpha).toBeLessThan(1);
    state.phase = "finished";
    delete state.pickups;
    view.update(state, 0, config);
    expect(depth!.value).toBe(height);
    view.update(state, 0.03, config);
    expect(opacity!.value).toBeGreaterThan(0);
    expect(opacity!.value).toBeLessThan(alpha);
    expect(depth!.value).toBeLessThan(height);
    expect(grid.position.toArray()).toEqual([2, 0, 1]);
    view.update(state, 0.25, config);
    expect(grid.visible).toBe(false);
    expect(opacity!.value).toBe(0);
    view.dispose();
    disposeScene(view.root);
  },
);
