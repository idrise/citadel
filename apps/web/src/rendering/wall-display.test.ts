import { expect, it } from "vite-plus/test";
import { Mesh, MeshPhysicalMaterial, PlaneGeometry, type WebGLRenderer } from "three";
import { createArenaWalls } from "./walls";
import { createInductionCourt } from "./induction-court";
import { disposeScene } from "./dispose-scene";

it("shares collision and pitch data across glass, posts and frames, freezing for pause and clearing reduced motion", () => {
  const root = createArenaWalls(0),
    court = createInductionCourt(new PlaneGeometry());
  court.walls.attach(root);
  const levels = new Float32Array(12);
  levels[2] = 0.75;
  court.walls.update(0.02, false, 0.5, levels);
  const keys = new Set<string>();
  for (const name of ["wall-panel", "wall-cap", "corner-post"]) {
    const mesh = root.getObjectByName(name) as Mesh;
    const material = mesh.material as MeshPhysicalMaterial;
    keys.add(material.customProgramCacheKey());
    const shader = {
      uniforms: {},
      vertexShader: "#include <begin_vertex>",
      fragmentShader: "#include <emissivemap_fragment>",
    } as Parameters<typeof material.onBeforeCompile>[0];
    material.onBeforeCompile(shader, {} as WebGLRenderer);
    expect(shader.uniforms.courtHits!.value).toBe(court.hits);
    expect(shader.uniforms.wallNotes!.value[2]).toBe(0.75);
    if (name === "wall-cap")
      expect(mesh.geometry.getAttribute("sectionDepth").count).toBe(
        mesh.geometry.getAttribute("position").count,
      );
    court.walls.update(0, false);
    expect(shader.uniforms.wallKick!.value).toBe(0.5);
    court.walls.update(0, true);
    expect(shader.uniforms.wallNotes!.value[2]).toBe(0);
    expect(shader.uniforms.wallKick!.value).toBe(0);
    court.walls.update(0.02, false, 0.5, levels);
  }
  expect(keys.size).toBe(3);
  disposeScene(root);
  disposeScene(court.mesh);
});
