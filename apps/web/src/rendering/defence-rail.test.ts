import { Group, Mesh, Vector3 } from "three";
import { expect, it } from "vite-plus/test";
import { createArena, fortress } from "../simulation/arena";
import { createMatch } from "../simulation/match";
import { polygonEdges } from "../simulation/polygon";
import { dot, sub } from "../simulation/vector";
import { createDefenceRail } from "./defence-rail";
import { disposeScene } from "./dispose-scene";
import { createPickupShieldView } from "./pickup-shield-view";

it("joins both rendered rail edges and the Shield to the new walls without rebuilding meshes", () => {
  const root = new Group();
  const rail = createDefenceRail(0xff8055);
  const shields = createPickupShieldView(root);
  const shield = root.getObjectByName("pickup-shield-arc-0") as Mesh;
  root.add(rail.mesh);
  const railGeometry = rail.mesh.geometry;
  const shieldGeometry = shield.geometry;
  const state = createMatch();
  state.phase = "playing";
  state.players[0]!.pickupShieldUntil = 10;
  for (const shape of ["classic", "wide", "rounded"] as const) {
    state.arena = createArena(4, undefined, 0.27, 1, shape);
    rail.place(state.arena, fortress(0, state.arena), 1, 1);
    shields.update(state, 0, false);
    const edges = polygonEdges(state.arena.vertices);
    for (const mesh of [rail.mesh, shield]) {
      expect(mesh.visible).toBe(true);
      const position = mesh.geometry.getAttribute("position");
      const uv = mesh.geometry.getAttribute("uv");
      const point = new Vector3();
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i);
        mesh.localToWorld(point);
        const clearance = Math.min(
          ...edges.map(({ start, normal }) => dot(sub({ x: point.x, y: point.z }, start), normal)),
        );
        expect(clearance).toBeGreaterThan(-1e-6);
        if (uv.getX(i) === 0 || uv.getX(i) === 1) expect(clearance).toBeCloseTo(0, 5);
      }
    }
    expect(rail.mesh.geometry).toBe(railGeometry);
    expect(shield.geometry).toBe(shieldGeometry);
  }
  disposeScene(root);
});
