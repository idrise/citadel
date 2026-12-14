import { expect, it } from "vite-plus/test";
import { Color, Group, Vector3, Mesh, MeshPhysicalMaterial, type WebGLRenderer } from "three";
import { createBallReflections } from "./ball-reflections";
import { createBallView } from "./ball-view";
import { createMatch } from "../simulation/match";
import { MAX_LIVE_BALLS } from "../simulation/arena-tuning";
import { SEATS } from "./palette";
import { arcGeometry } from "./arc";
import { createArenaView } from "./arena-view";
import { createStage } from "./stage";
import { disposeScene } from "./dispose-scene";
import { createWallDisplay } from "./wall-display";

it.each([1.4, 1.55, 2.1])(
  "smooths both sides of the %s radius bat without rounding its cut ends",
  (radius) => {
    const geometry = arcGeometry(radius, -0.58, 0.58, 0.28, 0.85);
    const p = geometry.getAttribute("position"),
      n = geometry.getAttribute("normal");
    let ends = 0,
      inner = 0,
      outer = 0;
    for (let i = 0; i < n.count; i++) {
      // Bevels and caps lie outside the central 0.85 unit face.
      if (p.getY(i) > 0.001 || p.getY(i) < -0.851 || Math.abs(n.getY(i)) > 0.68) continue;
      const normal = new Vector3().fromBufferAttribute(n, i);
      expect(normal.length()).toBeCloseTo(1, 6);
      const direction = new Vector3().fromBufferAttribute(p, i).setY(0).normalize();
      const dot = direction.dot(normal.setY(0).normalize());
      // The bevel offsets both ends 0.025 units beyond the radial cut.
      if (Math.abs(dot) < 0.025) {
        expect(Math.abs(n.getX(i))).toBeCloseTo(Math.sin(0.58), 3);
        expect(n.getY(i)).toBeCloseTo(0);
        ends++;
      } else if (dot > 0) {
        expect(dot).toBeCloseTo(1, 6);
        expect(n.getY(i)).toBeCloseTo(p.getY(i) < -0.4 ? 0.305 : 0.629, 2);
        outer++;
      } else {
        expect(dot).toBeCloseTo(-1, 6);
        expect(n.getY(i)).toBeCloseTo(p.getY(i) < -0.4 ? 0.305 : 0.629, 2);
        inner++;
      }
    }
    expect(ends).toBeGreaterThan(0);
    expect(inner).toBeGreaterThan(60);
    expect(outer).toBeGreaterThan(60);
    geometry.dispose();
  },
);
it("shares a bounded light pool across bat and wall surfaces, including the glass", () => {
  const stage = createStage(0);
  createWallDisplay([], []).attach(stage.base, stage.orbs);
  const bat = (stage.paddles[0]!.material as MeshPhysicalMaterial[])[1]!;
  const glass = (stage.base.getObjectByName("wall-panel") as Mesh).material as MeshPhysicalMaterial;
  for (const material of [bat, glass]) {
    expect(material.metalness).toBeGreaterThan(0.9);
    expect(material.roughness).toBeLessThan(0.3);
    const shader = {
      uniforms: {},
      vertexShader: "#include <begin_vertex>",
      fragmentShader: "#include <emissivemap_fragment>",
    } as Parameters<typeof material.onBeforeCompile>[0];
    material.onBeforeCompile(shader, {} as WebGLRenderer);
    expect(shader.uniforms.orbPositions).toBe(stage.orbs.uniforms.orbPositions);
    expect(shader.uniforms.orbCount).toBe(stage.orbs.uniforms.orbCount);
  }
  for (let i = 0; i < MAX_LIVE_BALLS + 6; i++)
    stage.orbs.add(new Vector3(i, 0.58, 2), 1, new Color(0x88ccff));
  expect(stage.orbs.uniforms.orbCount.value).toBe(MAX_LIVE_BALLS);
  disposeScene(stage.root);
});
it("tracks rendered colour and scale through arrival and departure, clearing when effects are reduced", () => {
  const root = new Group(),
    pool = createBallReflections(),
    view = createBallView(root, pool),
    state = createMatch();
  const { orbPositions, orbColours, orbCount } = pool.uniforms;
  state.phase = "playing";
  const ball = state.balls[0]!;
  view.update(state, false, 8, undefined, false, "high", 0);
  expect(orbCount.value).toBe(0);
  view.update(state, false);
  expect(orbCount.value).toBe(1);
  const light = orbPositions.value[0]!;
  expect(light.w).toBeGreaterThan(0);
  expect(light.w).toBeLessThan(1);
  expect(light.x).toBeCloseTo(ball.position.x);
  expect(orbColours.value[0]!.getHex()).toBe(SEATS[ball.seat]!.colour);
  ball.phase = "active";
  state.tick++;
  view.update(state, false, 8, new Map([[ball.id, 1]]), false, "medium", 0.2);
  expect(orbColours.value[0]!.getHex()).toBe(SEATS[1].colour);
  expect(light.w).toBe(1);
  view.update(state, false, 8, undefined, false, "low");
  expect(orbCount.value).toBe(0);
  view.update(state, false);
  view.depart();
  view.update(state, false, 8, undefined, true, "high", 0.08);
  expect(light.y).toBeGreaterThan(0.58);
  view.update(state, true);
  expect(orbCount.value).toBe(0);
  disposeScene(root);
});

it("reflects the bat's own visible bank at its rendered size and drops lost capsules and reduced effects", () => {
  const state = createMatch(2026);
  state.phase = "playing";
  const view = createArenaView(0, state.arena);
  const options = { humanSeat: 0, preview: false, slowdown: false, reducedEffects: false };
  const read = (id: number) => {
    const mesh = view.root.getObjectByName("paddle-" + id) as Mesh;
    const face = (mesh.material as MeshPhysicalMaterial[])[1]!;
    const shader = {
      uniforms: {},
      vertexShader: "#include <begin_vertex>",
      fragmentShader: "#include <emissivemap_fragment>",
    } as Parameters<typeof face.onBeforeCompile>[0];
    face.onBeforeCompile(shader, {} as WebGLRenderer);
    expect(shader.fragmentShader).not.toContain("studioLight");
    return shader.uniforms;
  };
  const bat = read(0),
    other = read(1);
  view.update(state, 0, options);
  expect(bat.capsuleCount!.value).toBe(3);
  expect(other.capsuleBases!.value).not.toBe(bat.capsuleBases!.value);
  const piece = view.root.getObjectByName("health-0-0")!;
  const position = bat.capsuleBases!.value[0];
  expect(position.toArray()).toEqual([...piece.position.toArray(), piece.scale.x]);
  state.players[0]!.health[1] = false;
  view.update(state, 0.1, { ...options, actorPieceScales: [[0.5, 1, 1]] });
  expect(bat.capsuleCount!.value).toBe(2);
  expect(other.capsuleCount!.value).toBe(3);
  expect(position.toArray()).toEqual([...piece.position.toArray(), piece.scale.x]);
  expect(position.y).toBeLessThan(0);
  view.update(state, 0.1, { ...options, reducedEffects: true });
  expect(bat.capsuleCount!.value).toBe(0);
  view.dispose();
  disposeScene(view.root);
});
