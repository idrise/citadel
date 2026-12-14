import {
  Box3,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  ShaderMaterial,
  Vector3,
} from "three";
import { expect, it } from "vite-plus/test";
import { createNeonLettering } from "./neon-lettering";
import { createSceneMenu } from "./scene-menu";
import { createVictoryFireworks } from "./victory-fireworks";

it("lets visible fireworks fade after leaving victory instead of clearing them on a mode change", () => {
  const root = new Group(),
    fireworks = createVictoryFireworks(root);
  fireworks.update(0.3, true, false, 0xff5c46);
  const visible = root.children.filter((item) => item.visible);
  expect(visible.length).toBeGreaterThan(0);
  fireworks.update(0, false, false, 0xff5c46);
  expect(root.children.filter((item) => item.visible)).toEqual(visible);
  fireworks.update(0.2, false, false, 0xff5c46);
  expect(root.children.some((item) => item.visible)).toBe(true);
  fireworks.update(2, false, false, 0xff5c46);
  expect(root.children.every((item) => !item.visible)).toBe(true);
  disposeScene(root);
});
import { disposeScene } from "./dispose-scene";
import { createMenuOverlay, MENU_BACKGROUND_GAIN } from "./menu-overlay";

it("builds CITADEL as low-polygon solid bevelled geometry with the arena neon shader", () => {
  const text = createNeonLettering("CITADEL", 2.15),
    mesh = text.children[0] as Mesh;
  mesh.geometry.computeBoundingBox();
  const bounds = mesh.geometry.boundingBox!;
  expect(bounds.max.z - bounds.min.z).toBeGreaterThan(0.3);
  expect(bounds.max.y - bounds.min.y).toBeGreaterThan(2);
  expect(mesh.geometry.getAttribute("position").count).toBeLessThan(20000);
  expect((mesh.material as MeshStandardMaterial).map).toBeNull();
  expect(((mesh.children[0] as Mesh).material as ShaderMaterial).name).toBe("NeonFeatureEdges");
  expect(Array.from(mesh.geometry.getAttribute("position").array).every(Number.isFinite)).toBe(
    true,
  );
  disposeScene(text);
});

it("projects Start and Settings without a roster selector, and waits before offering rematch", () => {
  const root = new Group(),
    camera = new PerspectiveCamera(44, 1280 / 900, 0.1, 180),
    menu = createSceneMenu(camera);
  root.add(camera);
  camera.position.set(0, 14, 25);
  camera.lookAt(0, 3, 0);
  camera.updateMatrixWorld(true);
  const state = { mode: "title" as const, count: 2, elapsed: 0, reduced: false };
  const controls = menu.update(state, 1280, 900);
  expect(controls.map((c) => c.action)).toEqual(["start", "options"]);
  expect(
    controls.every(
      (c) =>
        [c.left, c.top, c.width, c.height].every(Number.isFinite) && c.width > 0 && c.height > 0,
    ),
  ).toBe(true);
  expect(menu.update({ ...state, count: 16 }, 1280, 900)).toEqual(controls);
  expect(menu.update({ ...state, mode: "victory", elapsed: 0.8 }, 1280, 900)).toEqual([]);
  expect(
    menu.update({ ...state, mode: "victory", elapsed: 5 }, 1280, 900).map((c) => c.action),
  ).toEqual(["rematch", "options"]);
  expect(menu.update({ ...state, mode: "hidden" }, 1280, 900)).toEqual([]);
  disposeScene(root);
});

it("runs pooled neon fireworks after the rules end, freezes on pause, and suppresses motion in reduced mode", () => {
  const root = new Group(),
    fireworks = createVictoryFireworks(root);
  fireworks.update(0.3, true, false, 0xff5c46);
  expect(root.children).toHaveLength(4);
  const burst = root.children.find((p) => p.visible)!;
  expect(burst).toBeDefined();
  const edges = burst.children[1] as Mesh;
  expect((edges.material as ShaderMaterial).name).toBe("NeonFeatureEdges");
  const positions = Array.from(edges.geometry.getAttribute("edgeStart").array);
  expect(positions.every(Number.isFinite)).toBe(true);
  fireworks.update(0, true, false, 0xff5c46);
  expect(Array.from(edges.geometry.getAttribute("edgeStart").array)).toEqual(positions);
  fireworks.update(0.1, true, false, 0xff5c46);
  expect(Array.from(edges.geometry.getAttribute("edgeStart").array)).not.toEqual(positions);
  fireworks.update(0, true, true, 0xff5c46);
  expect(root.children.every((p) => !p.visible)).toBe(true);
  fireworks.update(0, false, false, 0xff5c46);
  expect(root.children.every((p) => !p.visible)).toBe(true);
  disposeScene(root);
});

it("keeps the same camera-relative title/control layout through every player count and camera pose", () => {
  const camera = new PerspectiveCamera(44, 1280 / 900, 0.1, 200),
    menu = createSceneMenu(camera);
  const state = { mode: "title" as const, count: 2, elapsed: 0, reduced: false };
  const original = menu.update(state, 1280, 900);
  for (const count of [2, 3, 4, 5, 6]) {
    camera.position.set(count * 3, 12 - count, -count * 2);
    camera.lookAt(0, 0, 0);
    const current = menu.update({ ...state, count }, 1280, 900);
    for (const control of current) {
      const previous = original.find((c) => c.action === control.action)!;
      for (const key of ["left", "top", "width", "height"] as const)
        expect(control[key]).toBeCloseTo(previous[key], 7);
    }
  }
  for (const [width, height] of [
    [360, 740],
    [1920, 1080],
  ]) {
    for (const control of menu.update(state, width!, height!)) {
      expect(control.left).toBeGreaterThanOrEqual(0);
      expect(control.top).toBeGreaterThanOrEqual(0);
      expect(control.left + control.width).toBeLessThanOrEqual(width!);
      expect(control.top + control.height).toBeLessThanOrEqual(height!);
    }
  }
  disposeScene(camera);
});

it.each(["title", "victory", "defeat"] as const)(
  "keeps the world title bright, dims settled results and restores normal play (%s)",
  (mode) => {
    const overlay = createMenuOverlay(),
      state = { mode, count: 4, elapsed: 5, reduced: false };
    overlay.update(state, 0, 1280, 900);
    expect(overlay.backgroundGain).toBe(mode === "title" ? 1 : MENU_BACKGROUND_GAIN);
    expect(MENU_BACKGROUND_GAIN).toBeLessThan(0.3);
    expect(overlay.dimmer.enabled).toBe(mode !== "title");
    expect(overlay.visible).toBe(true);
    overlay.update({ ...state, mode: "hidden" }, 2, 1280, 900);
    expect(overlay.backgroundGain).toBe(1);
    expect(overlay.dimmer.enabled).toBe(false);
    expect(overlay.visible).toBe(true); // The release version remains visible.
    overlay.update(state, 0.5, 1280, 900);
    expect(overlay.backgroundGain).toBeLessThanOrEqual(mode === "title" ? 1 : 0.2);
    overlay.update({ ...state, reduced: true }, 0, 1280, 900);
    expect(overlay.backgroundGain).toBe(mode === "title" ? 1 : MENU_BACKGROUND_GAIN);
    expect(overlay.visible).toBe(true);
    overlay.dispose();
  },
);

it("gives phone title and result controls finger-sized targets in portrait and landscape", () => {
  const camera = new PerspectiveCamera(44, 1, 0.1, 200);
  const menu = createSceneMenu(camera);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [667, 320],
    [768, 1024],
    [1024, 768],
  ]) {
    for (const mode of ["title", "victory", "defeat"] as const) {
      const controls = menu.update(
        { mode, count: 4, elapsed: 5, reduced: true, touch: true },
        width!,
        height!,
      );
      for (const control of controls) {
        expect(control.width).toBeGreaterThanOrEqual(44);
        expect(control.height).toBeGreaterThanOrEqual(44);
        expect(control.left).toBeGreaterThanOrEqual(12);
        expect(control.top).toBeGreaterThanOrEqual(12);
        expect(control.left + control.width).toBeLessThanOrEqual(width! - 12);
        expect(control.top + control.height).toBeLessThanOrEqual(height! - 12);
      }
    }
  }
  disposeScene(camera);
});

it("offers victory continuation after the result beat and Retry immediately on loss", () => {
  const camera = new PerspectiveCamera(44, 1, 0.1, 180),
    menu = createSceneMenu(camera);
  for (const [level, label] of [
    [1, "Next level"],
    [100, "Play again"],
  ] as const) {
    const state = { mode: "victory" as const, level, count: 4, elapsed: 0.89, reduced: false };
    expect(menu.update(state, 1280, 900)).toEqual([]);
    expect(
      menu.update({ ...state, elapsed: 0.9 }, 1280, 900).find((c) => c.action === "rematch")?.label,
    ).toBe(label);
  }
  expect(
    menu
      .update({ mode: "defeat", level: 45, count: 4, elapsed: 0, reduced: false }, 1280, 900)
      .find((c) => c.action === "retry")?.label,
  ).toBe("Retry");
  disposeScene(camera);
});

it("fits result button labels proportionally inside their original hit targets", () => {
  const camera = new PerspectiveCamera(44, 1, 0.1, 200);
  const menu = createSceneMenu(camera);
  for (const [width, height] of [
    [1280, 900],
    [390, 844],
    [844, 390],
  ] as const) {
    for (const [mode, level] of [
      ["victory", 1],
      ["victory", 100],
      ["defeat", 4],
      ["spectating", 4],
    ] as const) {
      const targets = menu.update(
        { mode, level, count: 4, elapsed: 5, reduced: false },
        width,
        height,
      );
      const sizes = new Map<string, number>();
      for (const target of targets) {
        const button = camera.getObjectByName(`scene-control:${target.action}`)!;
        const text = button.children.find((item) => item.name.startsWith("neon-text:"))!;
        const scale = text.getWorldScale(new Vector3());
        const bounds = new Box3().setFromObject(text);
        const size = bounds.getSize(new Vector3());
        const a = bounds.min.clone().project(camera);
        const b = bounds.max.clone().project(camera);
        expect(scale.x).toBeCloseTo(scale.y);
        expect((b.x - a.x) * width * 0.5).toBeLessThan(target.width * 0.86);
        expect((b.y - a.y) * height * 0.5).toBeLessThan(target.height * 0.52);
        expect(target.height).toBeGreaterThanOrEqual(44);
        sizes.set(target.action, size.y);
      }
      if (mode !== "victory") expect(sizes.get("back")).toBeCloseTo(sizes.get("options")!);
    }
  }
  disposeScene(camera);
});

it("keeps demotion text off the controls overlay", () => {
  const overlay = createMenuOverlay();
  const state = { mode: "defeat" as const, level: 2, count: 6, elapsed: 5, reduced: false };
  const normal = overlay.update(state, 0, 390, 844);
  expect(overlay.scene.getObjectByName("neon-text:DEMOTED TO LEVEL 01")).toBeUndefined();
  expect(overlay.update({ ...state, demotion: { from: 2, to: 1, count: 6 } }, 0, 390, 844)).toEqual(
    normal,
  );
  expect(overlay.scene.getObjectByName("neon-text:DEMOTED TO LEVEL 01")).toBeUndefined();
  overlay.dispose();
});

it.each([false, true])(
  "keeps the same centred Retry and secondary controls through elimination and defeat (demoted %s)",
  (demoted) => {
    const overlay = createMenuOverlay();
    const state = {
      mode: "spectating" as const,
      count: 6,
      elapsed: 0,
      reduced: false,
      ...(demoted ? { demotion: { from: 3, to: 2, count: 6 as const } } : {}),
    };
    for (const [width, height] of [
      [1280, 900],
      [390, 844],
      [844, 390],
      [667, 320],
    ] as const) {
      const early = overlay.update(state, 2, width, height);
      expect(early.map((control) => control.label)).toEqual(["Retry", "Back", "Settings"]);
      expect(overlay.backgroundGain).toBe(1);
      const retry = early[0]!;
      expect(retry.left + retry.width / 2).toBeCloseTo(width / 2, 6);
      expect(early[1]!.left + early[1]!.width).toBeLessThan(early[2]!.left);
      for (const control of early) {
        expect(control.width).toBeGreaterThanOrEqual(44);
        expect(control.height).toBeGreaterThanOrEqual(44);
        expect(control.top + control.height).toBeLessThanOrEqual(height - 12);
      }
      const button = overlay.scene.getObjectByName("scene-control:retry")!;
      expect(button.getObjectByName("neon-text:RETRY")).toBeDefined();
      expect(overlay.update({ ...state, mode: "defeat" }, 0, width, height)).toEqual(early);
      expect(overlay.update({ ...state, mode: "defeat", elapsed: 5 }, 2, width, height)).toEqual(
        early,
      );
      expect(overlay.scene.getObjectByName("scene-control:retry")).toBe(button);
      expect(overlay.backgroundGain).toBe(MENU_BACKGROUND_GAIN);
      expect(overlay.update({ ...state, mode: "hidden" }, 2, width, height)).toEqual([]);
    }
    overlay.dispose();
  },
);

it("keeps title controls centred across tablet ratios and the compact-width boundary", () => {
  const camera = new PerspectiveCamera(44, 1, 0.1, 200),
    menu = createSceneMenu(camera);
  for (const touch of [false, true])
    for (const [width, height] of [
      [680, 600],
      [699, 600],
      [700, 600],
      [701, 600],
      [699, 700],
      [700, 699],
      [768, 1024],
      [1024, 768],
    ]) {
      const controls = menu.update(
        { mode: "title", count: 6, elapsed: 5, reduced: false, touch },
        width!,
        height!,
      );
      for (const action of ["start", "options"])
        expect(
          controls.find((c) => c.action === action)!.left +
            controls.find((c) => c.action === action)!.width / 2,
          `${touch} ${width}x${height} ${action}`,
        ).toBeCloseTo(width! / 2, 6);
    }
  disposeScene(camera);
});

it("keeps primary markers and hover local to the visible plate and matches projected targets", () => {
  const camera = new PerspectiveCamera(44, 1, 0.1, 200),
    menu = createSceneMenu(camera);
  for (const mode of ["title", "defeat", "victory"] as const) {
    const primary = { title: "start", defeat: "retry", victory: "rematch" } as const;
    menu.hover(primary[mode]);
    for (const height of [390, 844]) {
      const targets = menu.update({ mode, elapsed: 5, count: 6, reduced: false }, 390, height);
      for (const target of targets) {
        const plate = camera.getObjectByName("scene-control:" + target.action)!.children[0] as Mesh;
        const u = (plate.material as ShaderMaterial).uniforms;
        expect(u.primary!.value).toBe(target.action === primary[mode]);
        expect(u.hover!.value).toBe(Number(target.action === primary[mode]));
        expect(u.size!.value.x).toBeCloseTo(target.width);
        expect(u.size!.value.y).toBeCloseTo(target.height);
      }
    }
  }
  disposeScene(camera);
});
