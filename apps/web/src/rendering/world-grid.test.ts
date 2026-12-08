import { Box3, Vector3 } from "three";
import { expect, it, vi } from "vite-plus/test";
import { createStage } from "./stage";
import {
  advanceGridDye,
  createWorldGrid,
  GRID_DYE_CYCLE_SECONDS,
  GRID_FADE_END,
  GRID_FADE_START,
} from "./world-grid";
import { createArenaCamera } from "./camera";
import { disposeScene } from "./dispose-scene";

it("places the exterior grid below the entire plinth with enough extent to hide its boundary", () => {
  const grid = createWorldGrid();
  const stage = createStage();
  const bounds = new Box3().setFromObject(grid);
  const arena = new Box3().setFromObject(stage.root);
  expect(bounds.max.y).toBeLessThan(arena.min.y);
  expect(bounds.min.y).toBeCloseTo(bounds.max.y);
  expect(bounds.max.x).toBeGreaterThan(GRID_FADE_END);
  expect(bounds.min.x).toBeLessThan(-GRID_FADE_END);
  expect(bounds.max.z).toBeGreaterThan(GRID_FADE_END);
  expect(bounds.min.z).toBeLessThan(-GRID_FADE_END);
  expect(grid.geometry.index!.count).toBe(6);
  disposeScene(grid);
  disposeScene(stage.root);
});

it("fades into the background before the far clip and keeps larger navigational cells distinct", () => {
  const grid = createWorldGrid();
  const camera = createArenaCamera();
  expect(GRID_FADE_START).toBeGreaterThan(20);
  expect(GRID_FADE_END).toBeGreaterThan(GRID_FADE_START);
  const furthestFadedPoint =
    camera.position.length() + new Vector3(GRID_FADE_END, 3.08, 0).length();
  expect(furthestFadedPoint).toBeLessThan(camera.far);
  expect(grid.material.uniforms.majorSpacing!.value).toBeGreaterThan(
    grid.material.uniforms.minorSpacing!.value,
  );
  expect(grid.castShadow).toBe(false);
  disposeScene(grid);
});

it("releases the grid shader and geometry with normal scene cleanup", () => {
  const grid = createWorldGrid();
  const geometry = vi.spyOn(grid.geometry, "dispose"),
    material = vi.spyOn(grid.material, "dispose");
  disposeScene(grid);
  expect(geometry).toHaveBeenCalledOnce();
  expect(material).toHaveBeenCalledOnce();
});

it("cycles the dye on its own clock while the exterior grid stays in place", () => {
  const grid = createWorldGrid();
  const other = createWorldGrid();
  const phase = grid.material.uniforms.dyePhase!;
  const start = grid.position.clone();
  const quarter = GRID_DYE_CYCLE_SECONDS / 4;
  advanceGridDye(grid, quarter, false);
  expect(phase.value).toBeCloseTo(Math.PI / 2);
  expect(other.material.uniforms.dyePhase!.value).toBe(0);
  expect(grid.position).toEqual(start);

  advanceGridDye(grid, quarter, true);
  advanceGridDye(grid, 0, false);
  advanceGridDye(grid, Number.NaN, false);
  expect(phase.value).toBeCloseTo(Math.PI / 2);

  advanceGridDye(grid, 4 * quarter, false);
  expect(phase.value).toBeCloseTo(Math.PI / 2);
  advanceGridDye(grid, quarter, false);
  expect(phase.value).toBeCloseTo(Math.PI);
  disposeScene(grid);
  disposeScene(other);
});
