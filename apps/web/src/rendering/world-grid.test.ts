import { createArena, PLAYER_COUNTS } from "../simulation/arena";
import { DIAL } from "./dial";
import { Box3, Vector3 } from "three";
import { expect, it, vi } from "vite-plus/test";
import { createStage } from "./stage";
import {
  advanceGridDye,
  createWorldGrid,
  createReturnSweep,
  dialRadius,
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

it("sweeps from the local bat in its colour and finishes before accepting another return", () => {
  const grid = createWorldGrid(),
    sweep = createReturnSweep(grid);
  const u = grid.material.uniforms;
  const hit = { type: "paddle" as const, seat: 1, position: { x: 0, y: -5 } };
  sweep.hit(hit, 0);
  sweep.hit({ ...hit, type: "wall" }, 1);
  expect(u.returnPhase!.value).toBe(1);
  sweep.hit(hit, 1);
  expect(u.returnAngle!.value).toBeCloseTo(-0.25);
  expect(u.returnColour!.value.getHex()).toBe(0xff850a);
  sweep.advance(0.32, false, false);
  sweep.hit({ ...hit, position: { x: 1, y: 0 } }, 1);
  sweep.advance(3, true, false);
  sweep.advance(NaN, false, false);
  expect(u.returnPhase!.value).toBeCloseTo(0.5);
  expect(u.returnAngle!.value).toBeCloseTo(-0.25);
  sweep.advance(3, false, false);
  expect(u.returnPhase!.value).toBe(1);
  sweep.hit(hit, 1);
  expect(u.returnPhase!.value).toBe(0);
  sweep.advance(0, true, true);
  expect(u.returnPhase!.value).toBe(1);
  sweep.hit(hit, 1);
  sweep.reset();
  expect(u.returnPhase!.value).toBe(1);
  disposeScene(grid);
});

it("keeps the dial clear of the most distant rendered post through rotation and resizing", () => {
  const outline = [
    { x: 0, y: 12 },
    { x: -9, y: 12 },
  ];
  expect(dialRadius(outline)).toBeCloseTo(16.6);
  expect(dialRadius(outline.map(({ x, y }) => ({ x: y, y: -x })))).toBeCloseTo(16.6);
  expect(dialRadius([{ x: 0, y: 26 }])).toBeCloseTo(27.6);
});

it.each(PLAYER_COUNTS)(
  "spaces the illuminated dial keys and ticks clear of each other for %i seats",
  (count) => {
    const radius = dialRadius(createArena(count).vertices);
    const spacing = (2 * Math.PI * radius) / (DIAL.sectors * DIAL.divisions);
    // Leave at least one full tick of dark space beside each major mark.
    expect(spacing - (DIAL.key + DIAL.tick) / 2).toBeGreaterThan(DIAL.tick);
    expect(DIAL.key).toBeGreaterThanOrEqual(2 * DIAL.tick);
    expect(radius + DIAL.width + 0.85).toBeLessThan(GRID_FADE_START);
  },
);
