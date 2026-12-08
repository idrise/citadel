import { Box2, Box3, Group, Mesh, Vector2, Vector3 } from "three";
import { expect, it } from "vite-plus/test";
import { createArena } from "../simulation/arena";
import { createArenaCamera, fitArenaCamera, FOREGROUND_PADDING } from "./camera";
import { createCameraMotion } from "./camera-motion";
import { createLevelIntro } from "./level-intro";
import { mobileMenuLayout } from "./mobile-menu-layout";
import { createWorldTitleAnchor } from "./world-title-anchor";
import { disposeScene } from "./dispose-scene";
import { POST_HEIGHT } from "./wall-section";

it("centres the reflected title over the floor and keeps every letter inside the walls", () => {
  for (const count of [2, 4, 6, 16] as const)
    for (const seat of [0, count - 1]) {
      const scene = new Group(),
        arena = createArena(count),
        camera = createArenaCamera(seat, arena),
        motion = createCameraMotion(camera),
        intro = createLevelIntro(scene),
        place = createWorldTitleAnchor(intro.root);
      for (const [width, height] of [
        [320, 568],
        [390, 844],
        [699, 700],
        [699, 600],
        [700, 600],
        [1024, 768],
        [1280, 900],
        [844, 390],
        [667, 320],
      ]) {
        const aspect = width! / height!,
          tilt = -0.95 * Math.max(0, Math.min(1, (1 - aspect) / 0.4));
        motion.layout(aspect);
        motion.update(0.1, false);
        const border = 1.09 - 0.06 * Math.max(0, Math.min(1, (1 - aspect) / 0.4));
        const framing = arena.vertices.flatMap(({ x, y }) =>
          [-2.73, POST_HEIGHT].map((elevation) => new Vector3(x * border, elevation, y * border)),
        );
        fitArenaCamera(camera, new Box3(), aspect, framing, FOREGROUND_PADDING);
        intro.update("CITADEL", 1, arena, seat, false, null, 1, tilt);
        place(camera, width!, height!, intro.raisedY, arena.vertices);
        const layout = mobileMenuLayout(width!, height!, false);
        expect(new Box3().setFromObject(intro.root).min.y).toBeGreaterThan(0.01);
        const face = intro.root.getObjectByName("neon-text:CITADEL")!.children[0] as Mesh;
        const bounds = face.geometry.boundingBox!;
        const corners = [bounds.min.x, bounds.max.x].flatMap((x) =>
          [bounds.min.y, bounds.max.y].flatMap((y) =>
            [bounds.min.z, bounds.max.z].map((z) =>
              new Vector3(x, y, z).applyMatrix4(face.matrixWorld).project(camera),
            ),
          ),
        );
        const projectFloor = (elevation: number) =>
          arena.vertices.map((p) => {
            const v = new Vector3(p.x, elevation, p.y).project(camera);
            return new Vector2(v.x, v.y);
          });
        const floorCentre = new Box2().setFromPoints(projectFloor(0)).getCenter(new Vector2());
        const lettering = new Box2().setFromPoints(corners.map((p) => new Vector2(p.x, p.y)));
        const titleCentre = lettering.getCenter(new Vector2());
        const caseName = `${count} players, seat ${seat}, ${width}×${height}`;
        expect(Math.abs(titleCentre.x - floorCentre.x) * (width! / 2), caseName).toBeLessThan(1);
        expect(Math.abs(titleCentre.y - floorCentre.y) * (height! / 2), caseName).toBeLessThan(1);
        const pixelWidth = lettering.getSize(new Vector2()).x * (width! / 2);
        expect(pixelWidth).toBeLessThanOrEqual(layout.title.width * 1.02);
        const startTop = layout.controls.start.y - layout.controls.start.height / 2;
        expect((1 - lettering.min.y) * (height! / 2), caseName).toBeLessThan(startTop - 6);

        const rim = projectFloor(POST_HEIGHT);
        for (const [index, start] of rim.entries()) {
          const edge = rim[(index + 1) % rim.length]!.clone().sub(start);
          const inside = Math.sign(edge.cross(floorCentre.clone().sub(start)));
          for (const x of [lettering.min.x, lettering.max.x])
            for (const y of [lettering.min.y, lettering.max.y])
              expect(edge.cross(new Vector2(x, y).sub(start)) * inside, caseName).toBeGreaterThan(
                0,
              );
        }
      }
      disposeScene(scene);
    }
});

it("keeps the rise and sink at a fixed size and floor position and ignores a hidden title", () => {
  const scene = new Group(),
    arena = createArena(6),
    camera = createArenaCamera(0, arena),
    intro = createLevelIntro(scene),
    place = createWorldTitleAnchor(intro.root);
  fitArenaCamera(camera, new Box3(new Vector3(-20, 0, -20), new Vector3(20, 2, 20)), 1);
  intro.update("CITADEL", 1, arena, 0, false, null, 1);
  place(camera, 800, 800, intro.raisedY, arena.vertices);
  const raised = intro.root.position.clone();
  const size = intro.root.scale.x;
  intro.update("CITADEL", 1, arena, 0, false, null, 0.01);
  place(camera, 800, 800, intro.raisedY, arena.vertices);
  expect(intro.root.scale.x).toBe(size);
  expect(intro.root.position.x).toBe(raised.x);
  expect(intro.root.position.z).toBe(raised.z);
  expect(new Box3().setFromObject(intro.root).max.y).toBeLessThan(0);
  intro.update("CITADEL", 1, arena, 0, false, null, 0);
  const before = intro.root.position.clone();
  place(camera, 600, 800, intro.raisedY, arena.vertices);
  expect(intro.root.position).toEqual(before);
  disposeScene(scene);
});
