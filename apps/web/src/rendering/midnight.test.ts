import { Box3, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from "three";
import { expect, it } from "vite-plus/test";
import { createArena } from "../simulation/arena";
import { createInductionCourt } from "./induction-court";
import { createSkyline } from "./skyline";
import { createLevelIntro } from "./level-intro";
import { disposeScene } from "./dispose-scene";
import { GRID_HEIGHT } from "./world-grid";
import { SEATS } from "./palette";

it("keeps a deterministic single instanced city below the deck and out of reflection cameras", () => {
  const a = createSkyline(),
    b = createSkyline();
  expect(a.mesh.count).toBeGreaterThan(500);
  expect(a.mesh.count).toBeLessThan(2500);
  expect(a.mesh.instanceMatrix.array).toEqual(b.mesh.instanceMatrix.array);
  expect(a.mesh.layers.isEnabled(0)).toBe(false);
  expect(new Box3().setFromObject(a.mesh).max.y).toBeLessThan(GRID_HEIGHT);
  disposeScene(a.mesh);
  disposeScene(b.mesh);
});
it("lets one city wave finish before starting another and respects pause and reduced effects", () => {
  const city = createSkyline();
  city.update(0.825, false, false);
  city.update(2, true, false);
  expect(city.phase.value).toBeCloseTo(0.5);
  city.celebrate(5, -3, 0xff3366);
  expect(city.origin.toArray()).toEqual([0, 0]);
  city.update(2, false, false);
  city.celebrate(5, -3, 0xff3366);
  expect(city.phase.value).toBe(0);
  expect(city.origin.toArray()).toEqual([5, -3]);
  expect(city.tint.getHex()).toBe(0xff3366);
  city.update(0.05, false, true);
  expect(city.phase.value).toBe(1);
  disposeScene(city.mesh);
});
it("keeps contact ripples bounded, preserves live waves, and clears reduced effects", () => {
  const court = createInductionCourt(new PlaneGeometry());
  const event = { type: "paddle" as const, seat: 2, position: { x: 3, y: -4 } };
  court.emit({ ...event, type: "arrival" });
  expect(court.hits.every((h) => h.z === 1)).toBe(true);
  court.emit(event);
  court.advance(0.26, false);
  expect(court.hits[0]!.toArray()).toEqual([3, -4, 0.5, 4.8]);
  expect(court.colours[0]!.getHex()).toBe(SEATS[2].colour);
  for (let i = 0; i < 30; i++) court.emit({ ...event, type: "wall", seat: -1 });
  expect(court.hits).toHaveLength(6);
  expect(court.hits[0]!.z).toBe(0.5);
  expect(court.hits[1]!.w).toBeLessThan(court.hits[0]!.w);
  court.advance(0.3, false);
  court.emit({ ...event, type: "damage" });
  expect(court.hits[0]!.w).toBeGreaterThan(4.8);
  court.advance(0.1, false);
  const radius = court.hits[0]!.z;
  const colour = court.colours[0]!.clone();
  court.advance(0, true);
  expect(court.hits[0]!.z).toBe(radius);
  expect(court.colours[0]!).toEqual(colour);
  court.advance(0.04, true);
  expect(court.hits[0]!.z).toBe(radius);
  expect(court.colours[0]!.b).toBeGreaterThan(0);
  expect(court.colours[0]!.b).toBeLessThan(colour.b);
  court.advance(0.15, false);
  expect(court.hits.every((h) => h.z === 1)).toBe(true);
  disposeScene(court.mesh);
});
it("keeps the hex floor and active ripples on the moving outline", () => {
  const initial = new PlaneGeometry(),
    next = new PlaneGeometry(2, 3);
  const court = createInductionCourt(initial);
  court.emit({ type: "paddle", seat: 0, position: { x: 1, y: 2 } });
  court.advance(0.13, false);
  court.place(next);
  expect(court.mesh.geometry).toBe(next);
  expect(court.hits[0]!.toArray()).toEqual([1, 2, 0.25, 4.8]);
  expect(Object.keys(court.mesh.material.uniforms).sort()).toEqual(["colours", "hits"]);
  expect(court.mesh.layers.isEnabled(0)).toBe(false);
  initial.dispose();
  disposeScene(court.mesh);
});
it("sweeps the alloy face during the reveal without rebuilding the logo or moving in reduced mode", () => {
  const root = new Group(),
    intro = createLevelIntro(root),
    arena = createArena(6);
  intro.update("CITADEL", 1, arena, 0, false, null, 0.4);
  const face = root.getObjectByName("neon-text:CITADEL")!.children[0] as Mesh;
  const material = face.material as ShaderMaterial;
  expect(material.uniforms.rise!.value).toBe(0.4);
  const bounds = face.geometry.boundingBox!;
  expect(bounds.getCenter(new Vector3()).length()).toBeLessThan(0.001);
  expect(bounds.max.z - bounds.min.z).toBeGreaterThan(0.15);
  intro.update("CITADEL", 1, arena, 0, true, null, 0.6);
  expect(material.uniforms.rise!.value).toBe(1);
  expect(root.getObjectByName("neon-text:CITADEL")!.children[0]).toBe(face);
  disposeScene(root);
});

it("marks recovery separately from ordinary wall hits and retires both on the same clock", () => {
  const court = createInductionCourt(new PlaneGeometry());
  const wall = { type: "wall" as const, seat: -1, position: { x: 2, y: 5 } };
  court.emit(wall);
  court.emit({ ...wall, recovered: true });
  expect(court.colours[1]!.getHex()).toBe(0xffb437);
  expect(court.colours[0]!.getHex()).not.toBe(court.colours[1]!.getHex());
  expect(court.hits[1]!.w).toBeGreaterThan(court.hits[0]!.w);
  court.advance(0.6, false);
  expect(court.hits.every((hit) => hit.z === 1)).toBe(true);
  disposeScene(court.mesh);
});

it("follows the audible music and clears rooftop and window accents on mute, pause or reduced effects", () => {
  const city = createSkyline();
  const u = city.mesh.material.uniforms;
  const notes = new Float32Array(12).fill(0.72);
  for (const [pause, reduced] of [
    [true, false],
    [false, true],
    [false, false],
  ] as const) {
    city.update(0.02, false, false, 0.9, notes);
    expect(u.pulse!.value).toBe(0.9);
    expect(u.pitches!.value).toEqual(notes);
    if (pause || reduced) city.update(0.02, pause, reduced, 0.9, notes);
    else city.update(0.02, false, false);
    expect(u.pitches!.value).toEqual(new Float32Array(12));
    expect(u.pulse!.value).toBe(0);
  }
  disposeScene(city.mesh);
});
