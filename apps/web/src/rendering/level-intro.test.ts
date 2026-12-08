import { Box3, Group, Mesh, Vector3 } from "three";
import { expect, it } from "vite-plus/test";
import { createArena } from "../simulation/arena";
import { createLevelIntro, levelIntroRise } from "./level-intro";
import { createArenaCamera, fitArenaCamera } from "./camera";
import { createMenuOverlay } from "./menu-overlay";
import { disposeScene } from "./dispose-scene";

it("raises and sinks within the unchanged countdown, freezes at a held time and suppresses motion in reduced mode", () => {
  expect(levelIntroRise(1.5, false)).toBe(0);
  expect(levelIntroRise(1, false)).toBe(1);
  expect(levelIntroRise(0.7, false)).toBe(1);
  expect(levelIntroRise(0.2, false)).toBeGreaterThan(0);
  expect(levelIntroRise(0.2, false)).toBeLessThan(1);
  expect(levelIntroRise(0, false)).toBe(0);
  expect(levelIntroRise(1.5, true)).toBe(1);
});
it("puts solid level lettering in the reflected world, fits every seat and hides it before play", () => {
  for (const count of [2, 3, 4, 5, 6] as const)
    for (let seat = 0; seat < count; seat++) {
      const scene = new Group(),
        arena = createArena(count),
        intro = createLevelIntro(scene);
      const camera = createArenaCamera(seat, arena);
      for (const level of [1, 5, 8, 95, 100]) {
        intro.update(
          level,
          0.8,
          arena,
          seat,
          false,
          null,
          undefined,
          0,
          Math.max(1, level - 1),
          level === 95 ? 90 : undefined,
        );
        for (const [width, height] of [
          [320, 568],
          [844, 390],
          [1280, 900],
        ]) {
          expect(intro.root.parent).toBe(scene);
          const text = intro.root.getObjectByName(
            `neon-text:LEVEL ${String(level).padStart(2, "0")}`,
          );
          expect(text).toBeDefined();
          const box = new Box3().setFromObject(intro.root);
          expect(box.min.y).toBeGreaterThan(0.02);
          const corners = arena.vertices.flatMap((p) => [
            new Vector3(p.x * 1.09, 0, p.y * 1.09),
            new Vector3(p.x * 1.09, 2.34, p.y * 1.09),
          ]);
          fitArenaCamera(camera, new Box3().setFromPoints(corners), width! / height!, corners);
          for (const lettering of intro.root.children[0]!.children) {
            const face = lettering.children[0] as Mesh;
            const local = face.geometry.boundingBox!;
            const projected = [local.min.x, local.max.x].flatMap((x) =>
              [local.min.y, local.max.y].flatMap((y) =>
                [local.min.z, local.max.z].map((z) =>
                  new Vector3(x, y, z).applyMatrix4(face.matrixWorld).project(camera),
                ),
              ),
            );
            expect(
              projected.every((p) => Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.95),
              JSON.stringify({ count, seat, width, height, level, projected }),
            ).toBe(true);
          }
        }
      }
      intro.update(1, 1.5, arena, seat, false);
      expect(new Box3().setFromObject(intro.root).max.y).toBeLessThan(0);
      intro.update(null, 0, arena, seat, false);
      expect(intro.root.visible).toBe(false);
      disposeScene(scene);
    }
});
it("adds reflected demotion lettering and leaves the world bright with no foreground countdown menu", () => {
  const root = new Group(),
    intro = createLevelIntro(root),
    arena = createArena(4);
  // The previous level can have a different roster from the demoted-to level.
  intro.update(7, 1, arena, 0, false, { from: 8, to: 7, count: 6 });
  expect(intro.root.getObjectByName("neon-text:DEMOTED")).toBeDefined();
  expect(intro.root.getObjectByName("neon-text:LEVEL 07")).toBeDefined();
  expect(intro.root.getObjectByName("neon-text:DEMOTED FROM 08")).toBeUndefined();
  const overlay = createMenuOverlay();
  expect(
    overlay.update({ mode: "level", level: 7, count: 4, elapsed: 0, reduced: true }, 0, 390, 844),
  ).toEqual([]);
  expect(overlay.visible).toBe(true); // The release version remains visible.
  expect(overlay.backgroundGain).toBe(1);
  overlay.dispose();
  disposeScene(root);
});
it("raises the Citadel title with the same reflected world geometry and retires it below the floor", () => {
  const root = new Group(),
    intro = createLevelIntro(root),
    arena = createArena(4);
  intro.update("CITADEL", 1, arena, 0, false, null, 1);
  expect(intro.root.getObjectByName("neon-text:CITADEL")).toBeDefined();
  expect(new Box3().setFromObject(intro.root).min.y).toBeGreaterThan(0.02);
  intro.update("CITADEL", 1, arena, 0, false, null, 0.01);
  expect(new Box3().setFromObject(intro.root).max.y).toBeLessThan(0);
  intro.update("CITADEL", 1, arena, 0, false, null, 0);
  expect(intro.root.visible).toBe(false);
  disposeScene(root);
});

it("places challenge changes and loss stakes below the level, replacing stale warnings and keeping the title clean", () => {
  const scene = new Group(),
    intro = createLevelIntro(scene),
    arena = createArena(4);
  intro.update(8, 0.8, arena, 0, false, null, undefined, 0, 7);
  const level = intro.root.getObjectByName("neon-text:LEVEL 08")!;
  const extra = intro.root.getObjectByName("neon-text:EXTRA BALL")!;
  const warning = intro.root.getObjectByName("neon-text:LOSS DROPS TO LEVEL 07")!;
  expect(extra.position.y).toBeLessThan(level.position.y);
  expect(warning.position.y).toBeLessThan(extra.position.y);
  intro.update(8, 0.8, arena, 0, false, null, undefined, 0, 8);
  expect(intro.root.getObjectByName("neon-text:LOSS DROPS TO LEVEL 07")).toBeUndefined();
  expect(intro.root.getObjectByName("neon-text:LOSS RETRIES LEVEL 08")).toBeDefined();
  intro.update("CITADEL", 1, arena, 0, false, null, 1);
  expect(intro.root.getObjectByName("neon-text:CITADEL")).toBeDefined();
  expect(intro.root.children[0]!.children).toHaveLength(1);
  disposeScene(scene);
});

it("wraps portrait loss stakes into larger short lines instead of shrinking the whole level sign", () => {
  const scene = new Group(),
    intro = createLevelIntro(scene),
    arena = createArena(6);
  intro.update(8, 0.8, arena, 0, false, null, undefined, -0.95, 7);
  expect(intro.root.getObjectByName("neon-text:EXTRA BALL")).toBeDefined();
  expect(intro.root.getObjectByName("neon-text:LOSS DROPS TO")).toBeDefined();
  expect(intro.root.getObjectByName("neon-text:LEVEL 07")).toBeDefined();
  intro.update(8, 0.8, arena, 0, false, null, undefined, 0, 7);
  expect(intro.root.getObjectByName("neon-text:LOSS DROPS TO LEVEL 07")).toBeDefined();
  expect(intro.root.getObjectByName("neon-text:LOSS DROPS TO")).toBeUndefined();
  disposeScene(scene);
});

it("keeps the sign fully raised for the calculated reading window and only sinks at the end", () => {
  const duration = 4.5;
  expect(levelIntroRise(duration, false, duration)).toBe(0);
  expect(levelIntroRise(duration - 0.4, false, duration)).toBe(1);
  expect(levelIntroRise(2, false, duration)).toBe(1);
  expect(levelIntroRise(0.45, false, duration)).toBe(1);
  expect(levelIntroRise(0.2, false, duration)).toBeLessThan(1);
  expect(levelIntroRise(0, false, duration)).toBe(0);
  expect(levelIntroRise(duration, true, duration)).toBe(1);
});
