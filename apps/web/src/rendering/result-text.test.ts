import {
  LinearFilter,
  PerspectiveCamera,
  Scene,
  type InstancedBufferGeometry,
  type Mesh,
  type ShaderMaterial,
  type WebGLRenderer,
} from "three";
import { expect, it, vi } from "vite-plus/test";
import { createResultText } from "./result-text";
import type { SceneMenuState } from "./scene-menu";
import { TEXT_PIXEL_WORLD_SIZE } from "./text-pixel-shader";
import { START_TRANSITION_SECONDS } from "./title-transition";

function fixture(width: number, height: number) {
  const renderer = {
    render: vi.fn(),
    clear: vi.fn(),
    setRenderTarget: vi.fn(),
    setClearColor: vi.fn(),
    getRenderTarget: () => null,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    getClearColor: vi.fn(),
    getClearAlpha: () => 1,
  } as unknown as WebGLRenderer;
  const camera = new PerspectiveCamera(44, width / height, 0.1, 200);
  const scene = new Scene();
  const result = createResultText(renderer, scene, camera);
  const mesh = scene.getObjectByName("neon-text-pixels") as Mesh<
    InstancedBufferGeometry,
    ShaderMaterial
  >;
  const uniforms = mesh.material.uniforms;
  return {
    mesh,
    uniforms,
    heading: (text: string) => scene.getObjectByName(`neon-text:${text}`)!,
    screenPosition: () => mesh.position.clone().project(camera),
    displayWidth: () =>
      (uniforms.grid!.value.x *
        TEXT_PIXEL_WORLD_SIZE *
        camera.projectionMatrix.elements[0]! *
        width) /
      (-2 * mesh.position.z),
    update: (menu: SceneMenuState, dt: number) => result.update(menu, dt, width, height),
    dispose: () => result.dispose(),
  };
}

const loss = { mode: "defeat", elapsed: 0, reduced: false, count: 4 } as const;

it.each([
  [1280, 900, 520],
  [390, 844, 319.8],
  [667, 320, 249.6],
])("holds FAILED through the wait and recedes for Retry at %ix%i", (width, height, max) => {
  const { mesh, uniforms, heading, screenPosition, displayWidth, update, dispose } = fixture(
    width,
    height,
  );
  update(loss, 0.18);
  const entering = mesh.position.clone();
  expect(mesh.visible).toBe(true);
  expect(uniforms.pixelMix!.value).toBeGreaterThan(0.7);
  expect(displayWidth()).toBeLessThan(max * 0.6);
  const failed = heading("FAILED");
  expect(failed.visible).toBe(false);
  update(loss, START_TRANSITION_SECONDS * 0.8 - 0.18);
  expect(mesh.visible).toBe(true);
  expect(failed.visible).toBe(true);
  update(loss, START_TRANSITION_SECONDS);
  expect(mesh.position.z).toBeGreaterThan(entering.z);
  expect(displayWidth()).toBeCloseTo(max);
  expect(uniforms.pixelMix!.value).toBe(0);
  expect(uniforms.brightnessGain!.value).toBeCloseTo(0.35);
  expect(mesh.visible).toBe(false);
  const face = failed.children[0] as Mesh;
  expect((face.material as ShaderMaterial).uniforms.opacity!.value).toBe(1);
  const held = mesh.position.clone();
  const centre = screenPosition();
  update({ ...loss, elapsed: 50 }, 50);
  expect(mesh.position).toEqual(held);

  update({ ...loss, mode: "title" }, 0);
  expect(mesh.position).toEqual(held);
  update({ ...loss, mode: "level" }, 0.3);
  expect(mesh.position.z).toBeLessThan(held.z);
  expect(screenPosition().y).toBeGreaterThan(centre.y + 0.1);
  update({ ...loss, mode: "level" }, 0.35);
  expect(mesh.visible).toBe(false);
  expect(failed.visible).toBe(false);
  dispose();
});

it("holds a high-resolution texture during demotion and reuses it when the match completes", () => {
  const { mesh, heading, update, dispose } = fixture(1280, 900);
  update({ ...loss, mode: "spectating" }, 1);
  expect(heading("FAILED").visible).toBe(true);

  const demotion = { from: 2, to: 1, count: 4 } as const;
  const demotedLoss = { ...loss, level: demotion.from, demotion };
  update({ ...demotedLoss, mode: "spectating" }, 1);
  expect(heading("FAILED").visible).toBe(false);
  const demoted = heading("DEMOTED");
  const destination = heading("TO LEVEL 01");
  expect(destination.visible).toBe(true);
  expect(destination.parent).toBe(demoted.parent);
  expect(destination.position.y).toBeLessThan(demoted.position.y);
  expect(heading("TO LEVEL 02")).toBeUndefined();
  const face = demoted.children[0] as Mesh;
  const material = face.material as ShaderMaterial;
  const sprite = material.uniforms.sprite!.value;
  expect(sprite.image.height).toBe(320);
  expect(sprite.minFilter).toBe(LinearFilter);
  expect(material.premultipliedAlpha).toBe(true);
  expect(material.uniforms.bloomGain!.value).toBeGreaterThan(0);
  const held = mesh.position.clone();
  update(demotedLoss, 0);
  expect(demoted.visible).toBe(true);
  expect(destination.visible).toBe(true);
  expect(mesh.visible).toBe(false);
  expect(mesh.position).toEqual(held);
  expect((face.material as ShaderMaterial).uniforms.sprite!.value).toBe(sprite);

  update({ ...demotedLoss, mode: "level", level: demotion.to }, 0);
  expect(demoted.visible).toBe(false);
  expect(destination.visible).toBe(false);
  expect(mesh.visible).toBe(false);

  // A saved demotion into this level does not describe a new loss at this level.
  update({ ...demotedLoss, level: demotion.to }, 1);
  expect(heading("FAILED").visible).toBe(true);
  expect(demoted.visible).toBe(false);
  expect(destination.visible).toBe(false);
  dispose();
});

it.each([
  [1280, 900, 520],
  [390, 844, 319.8],
  [667, 320, 249.6],
])("holds the same FAILED heading at %ix%i as the surviving bots finish", (width, height, max) => {
  const { mesh, heading, displayWidth, update, dispose } = fixture(width, height);
  update({ ...loss, mode: "spectating" }, 1);
  const failed = heading("FAILED");
  expect(failed.visible).toBe(true);
  expect(mesh.visible).toBe(false);
  expect(displayWidth()).toBeCloseTo(max);
  const held = mesh.position.clone();
  update(loss, 0);
  expect(heading("FAILED")).toBe(failed);
  expect(failed.visible).toBe(true);
  expect(mesh.visible).toBe(false);
  expect(mesh.position).toEqual(held);
  dispose();
});

it.each([
  [1280, 900],
  [390, 844],
])("pulses one victory heading, emits sparks, and holds the heading at %ix%i", (width, height) => {
  const { mesh, uniforms, heading, displayWidth, update, dispose } = fixture(width, height);
  const won = { ...loss, mode: "victory" as const };
  update({ ...won, elapsed: 0.3 }, 0.3);
  const youWin = heading("YOU WIN");
  const face = youWin.children[0] as Mesh;
  const material = face.material as ShaderMaterial;
  expect(youWin.visible).toBe(true);
  expect(mesh.visible).toBe(false);
  const normalWidth = displayWidth();
  const normalGlow = material.uniforms.bloomGain!.value;
  update({ ...won, elapsed: 0.78 }, 0.48);
  expect(displayWidth()).toBeGreaterThan(normalWidth * 1.05);
  expect(displayWidth()).toBeLessThanOrEqual(width - 40 + 1e-9);
  expect(material.uniforms.bloomGain!.value).toBeGreaterThan(normalGlow);
  expect(mesh.visible).toBe(false);

  update({ ...won, elapsed: 1 }, 0.22);
  expect(youWin.visible).toBe(true);
  expect(material.uniforms.opacity!.value).toBe(1);
  expect(mesh.visible).toBe(true);
  expect(mesh.position).toEqual(youWin.parent!.position);
  expect(uniforms.firework!.value).toBeGreaterThan(0);
  expect(uniforms.pixelMix!.value).toBe(1);

  update({ ...won, elapsed: 3 }, 2);
  expect(mesh.visible).toBe(false);
  expect(youWin.visible).toBe(true);
  const held = mesh.position.clone();
  update({ ...won, elapsed: 30 }, 27);
  expect(youWin.visible).toBe(true);
  expect(mesh.position).toEqual(held);
  update(
    {
      ...won,
      elapsed: 30,
      settings: {
        open: true,
        touch: false,
        showPause: false,
        needsSound: false,
        effectsVolume: 0,
        musicVolume: 0,
        mouseSensitivity: 1,
      },
    },
    0,
  );
  expect(youWin.visible).toBe(false);
  update({ ...won, elapsed: 30 }, 0);
  expect(youWin.visible).toBe(true);
  expect(mesh.position).toEqual(held);
  expect(mesh.visible).toBe(false);
  update({ ...won, mode: "level" }, 0);
  expect(mesh.position).toEqual(held);
  update({ ...won, mode: "level" }, START_TRANSITION_SECONDS);
  expect(youWin.visible).toBe(false);
  expect(mesh.visible).toBe(false);
  dispose();
});

it("holds a steady victory heading immediately with reduced effects", () => {
  const { mesh, heading, update, dispose } = fixture(390, 844);
  const won = { ...loss, mode: "victory" as const, reduced: true };
  update(won, 0);
  const youWin = heading("YOU WIN");
  expect(mesh.visible).toBe(false);
  expect(youWin.visible).toBe(true);
  const held = mesh.position.clone();
  update({ ...won, elapsed: 1 }, 1);
  expect(mesh.position).toEqual(held);
  expect(mesh.visible).toBe(false);
  expect(youWin.visible).toBe(true);
  update({ ...won, mode: "title" }, 0);
  expect(mesh.visible).toBe(false);
  expect(youWin.visible).toBe(false);
  dispose();
});
