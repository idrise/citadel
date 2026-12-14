import {
  PointLight,
  Group,
  PerspectiveCamera,
  Scene,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type InstancedBufferGeometry,
  type Mesh,
  type ShaderMaterial,
  type WebGLRenderer,
} from "three";
import { expect, it, vi } from "vite-plus/test";
import { renderNeonTextSprite } from "./neon-text-sprite";
import { createTextPixelBursts, createTextPixelGeometry } from "./text-pixel-bursts";

vi.mock("./neon-text-sprite", () => ({
  renderNeonTextSprite: vi.fn(() => new WebGLRenderTarget(8, 4)),
}));

function rendererFixture() {
  const previous = new WebGLRenderTarget();
  const render = vi.fn<WebGLRenderer["render"]>();
  const setRenderTarget = vi.fn<WebGLRenderer["setRenderTarget"]>();
  const renderer = {
    render,
    setRenderTarget,
    getRenderTarget: () => previous,
    getActiveCubeFace: () => 2,
    getActiveMipmapLevel: () => 1,
  } as unknown as WebGLRenderer;
  return { renderer, previous, render, setRenderTarget };
}

it("gives every source texel one independently addressable quad", () => {
  const geometry = createTextPixelGeometry(3, 2);
  expect(geometry.instanceCount).toBe(6);
  expect(Array.from(geometry.getAttribute("texel").array)).toEqual([
    0, 0, 1, 0, 2, 0, 0, 1, 1, 1, 2, 1,
  ]);
  expect(geometry.index?.count).toBe(6);
  geometry.dispose();
});

it("sets the display pixel density from the current target, including supersampling and downscaling", () => {
  const scene = new Scene();
  const { renderer } = rendererFixture();
  const bursts = createTextPixelBursts(renderer, scene, ["SAVE!"]);
  const mesh = scene.children[0] as Mesh<InstancedBufferGeometry, ShaderMaterial>;
  const camera = new PerspectiveCamera();
  for (const density of [0.65, 1, 2]) {
    const drawing = {
      getCurrentViewport: (target: import("three").Vector4) =>
        target.set(0, 0, 1200 * density, 800 * density),
      getSize: (target: import("three").Vector2) => target.set(1200, 800),
    } as WebGLRenderer;
    mesh.onBeforeRender(drawing, scene, camera, mesh.geometry, mesh.material, new Group());
    expect(mesh.material.uniforms.pixelDensity!.value).toBe(density);
  }
  bursts.dispose();
});

it("warms each distinct sprite at startup for bloom and direct rendering and reuses it on every emit", () => {
  const bake = vi.mocked(renderNeonTextSprite).mockClear();
  const { renderer, previous, render, setRenderTarget } = rendererFixture();
  const warmedSprites = new Set();
  const scene = new Scene();
  const light = new PointLight();
  scene.add(light);
  render.mockImplementation((scene) => {
    expect(scene.children.filter((object) => object instanceof PointLight)).toHaveLength(1);
    for (const object of scene.children) {
      if (object instanceof PointLight) continue;
      const mesh = object as Mesh<InstancedBufferGeometry, ShaderMaterial>;
      warmedSprites.add(mesh.material.uniforms.sprite!.value);
    }
  });
  const bursts = createTextPixelBursts(renderer, scene, ["SAVE!", "GREAT!", "SAVE!"]);
  expect(bake.mock.calls.map(([, text]) => text)).toEqual(["SAVE!", "GREAT!"]);
  expect(warmedSprites).toEqual(new Set(bake.mock.results.map(({ value }) => value.texture)));
  expect(render).toHaveBeenCalledTimes(3);
  expect(setRenderTarget.mock.calls).toEqual([
    [expect.any(WebGLRenderTarget)],
    [null],
    [previous, 2, 1],
  ]);
  const meshes = scene.children.filter((object) => object !== light);
  expect(meshes.every((mesh) => !mesh.visible)).toBe(true);
  for (let i = 0; i < 12; i++) bursts.emit("SAVE!", new Vector3(i, 0, 0), 0xff8c6a);
  expect(meshes).toHaveLength(7);
  const [first, second] = meshes;
  expect(first!.position.x).toBe(11);
  expect(second!.position.x).toBe(1);
  bursts.update(0.6, false);
  bursts.update(0, false);
  expect(meshes.filter((mesh) => mesh.visible)).toHaveLength(6);
  bursts.update(1.25, false);
  expect(meshes.every((mesh) => !mesh.visible)).toBe(true);
  bursts.emit("GREAT!", new Vector3(), 0xffffff);
  bursts.update(0, true);
  expect(meshes.every((mesh) => !mesh.visible)).toBe(true);
  bursts.emit("SAVE!", new Vector3(), 0xffffff);
  bursts.reset();
  expect(meshes.every((mesh) => !mesh.visible)).toBe(true);
  expect(bake).toHaveBeenCalledTimes(2);
  expect(render).toHaveBeenCalledTimes(3);
  const targets = bake.mock.results.map(({ value }) => vi.spyOn(value, "dispose"));
  bursts.dispose();
  expect(scene.children).toEqual([light]);
  light.dispose();
  for (const dispose of targets) expect(dispose).toHaveBeenCalledOnce();
});

it("keeps one clock-driven cue independent of active rewards and resets it with the viewport", () => {
  const scene = new Scene();
  const { renderer } = rendererFixture();
  const bursts = createTextPixelBursts(renderer, scene, ["3", "GO!", "SAVE!"]);
  const position = new Vector3(1, 2, 3);
  bursts.emit("SAVE!", position, 0xffffff);
  bursts.showTimed({
    text: "3",
    position,
    colour: 0xffab83,
    motion: "countdown",
    age: 0.4,
    still: false,
  });
  const cue = scene.children.at(-1) as Mesh<InstancedBufferGeometry, ShaderMaterial>;
  const size = cue.material.uniforms.magnification!.value;
  const firstSprite = cue.material.uniforms.sprite!.value;
  bursts.update(0.5, false);
  expect(cue.visible).toBe(true);
  expect(cue.material.uniforms.magnification!.value).toBe(size);
  expect(cue.material.uniforms.brightnessGain!.value).toBe(1);
  expect(scene.children.filter((mesh) => mesh.visible)).toHaveLength(2);
  bursts.showTimed({ text: "GO!", position, colour: 0xa5ffad, motion: "go", age: 0, still: true });
  expect(cue.material.uniforms.sprite!.value).not.toBe(firstSprite);
  expect(cue.material.uniforms.opacity!.value).toBe(1);
  expect(cue.material.uniforms.magnification!.value).toBe(1);
  bursts.reset();
  expect(scene.children.some((mesh) => mesh.visible)).toBe(false);
  bursts.dispose();
});

it("scatters pixels from a held text anchor and clears the scatter when reused", () => {
  const scene = new Scene();
  const bursts = createTextPixelBursts(rendererFixture().renderer, scene, ["YOU WIN"]);
  const sprite = {
    text: "YOU WIN",
    position: new Vector3(),
    colour: 0xffcf79,
    opacity: 0.8,
    pixelMix: 1,
    brightnessGain: 1,
  } as const;
  const cue = scene.children.at(-1) as Mesh<InstancedBufferGeometry, ShaderMaterial>;
  const { firework, pixelMix, opacity } = cue.material.uniforms;
  bursts.showHeld({ ...sprite, scatterAge: 0.3 });
  expect([firework!.value, pixelMix!.value, opacity!.value]).toEqual([0.3, 1, 0.8]);
  expect(cue.visible).toBe(true);
  bursts.showHeld({ ...sprite, pixelMix: 0 });
  expect([firework!.value, pixelMix!.value, opacity!.value]).toEqual([0, 0, 0.8]);
  bursts.showHeld(null);
  expect(cue.visible).toBe(false);
  bursts.dispose();
});

it("renders overlapping rewards with independent preloaded sprites, positions and reduced-motion behaviour", () => {
  const scene = new Scene();
  const { renderer } = rendererFixture();
  const waves = createTextPixelBursts(renderer, scene, ["SAVE!", "+1"]);
  waves.emit("SAVE!", new Vector3(1, 2, 3), 0xff8c6a);
  waves.emit("+1", new Vector3(3, 4, 5), 0xd7f783, "award");
  waves.update(0.42, false);
  const [save, supply] = scene.children.filter((mesh) => mesh.visible) as Mesh<
    InstancedBufferGeometry,
    ShaderMaterial
  >[];
  expect(save!.position.toArray()).toEqual([1, 2, 3]);
  expect(supply!.position.toArray()).toEqual([3, 4, 5]);
  expect(save!.geometry).not.toBe(supply!.geometry);
  expect(save!.material.uniforms.sprite!.value).not.toBe(supply!.material.uniforms.sprite!.value);
  expect(save!.material.uniforms.tint!.value.getHex()).toBe(0xff8c6a);
  expect(supply!.material.uniforms.tint!.value.getHex()).toBe(0xd7f783);
  expect(supply!.material.uniforms.sheen!.value).toBeGreaterThan(0);
  waves.update(0.73, false);
  expect(save!.visible).toBe(true);
  expect(supply!.visible).toBe(false);
  waves.update(0, true);
  expect(scene.children.some((mesh) => mesh.visible)).toBe(false);
  waves.emit("+1", new Vector3(), 0xd7f783, "stationary");
  waves.update(0.6, true);
  expect(save!.visible).toBe(true);
  expect(save!.material.uniforms.opacity!.value).toBe(1);
  expect(save!.material.uniforms.magnification!.value).toBe(1);
  expect(save!.material.uniforms.pixelMix!.value).toBe(0);
  waves.update(1, true);
  expect(scene.children.some((mesh) => mesh.visible)).toBe(false);
  waves.dispose();
});

it("projects live clearance into the render target and clears it when a burst slot is reused", () => {
  const scene = new Scene();
  const { renderer } = rendererFixture();
  const bursts = createTextPixelBursts(renderer, scene, ["SAVE!", "+1"]);
  const centre = new Vector3(-2, 0, -10);
  const radii = new Vector2(2, 1);
  const camera = new PerspectiveCamera(90, 2, 0.1, 100);
  const drawing = {
    getCurrentViewport: (target: Vector4) => target.set(5, 10, 800, 400),
    getSize: (target: Vector2) => target.set(400, 200),
  } as WebGLRenderer;
  const [save, supply] = scene.children as Mesh<InstancedBufferGeometry, ShaderMaterial>[];
  const group = new Group();
  const zone = save!.material.uniforms.clearance!.value as Vector4;

  bursts.emit("SAVE!", new Vector3(), 0xffffff, "rush", {
    opacity: 0.56,
    brightnessGain: 0.6,
    clearance: { centre, radii },
  });
  bursts.emit("+1", new Vector3(), 0xffffff, "award");
  bursts.update(0.4, false);
  expect(save!.material.uniforms.opacity!.value).toBe(0.56);
  expect(save!.material.uniforms.brightnessGain!.value).toBe(0.6);
  expect(supply!.material.uniforms.opacity!.value).toBe(1);
  expect(supply!.material.uniforms.brightnessGain!.value).toBe(1);
  expect(supply!.material.uniforms.clearance!.value.toArray()).toEqual([0, 0, 0, 0]);

  save!.onBeforeRender(drawing, scene, camera, save!.geometry, save!.material, group);
  expect(zone.x).toBeCloseTo(365);
  expect(zone.y).toBeCloseTo(210);
  expect(zone.z).toBeCloseTo(40);
  expect(zone.w).toBeCloseTo(20);

  centre.x = 3;
  save!.onBeforeRender(drawing, scene, camera, save!.geometry, save!.material, group);
  expect(zone.x).toBeCloseTo(465);
  radii.set(0, 0);
  save!.onBeforeRender(drawing, scene, camera, save!.geometry, save!.material, group);
  expect(zone.toArray()).toEqual([0, 0, 0, 0]);

  radii.set(2, 1);
  bursts.reset();
  bursts.emit("+1", new Vector3(), 0xffffff, "award");
  bursts.update(0.4, false);
  save!.onBeforeRender(drawing, scene, camera, save!.geometry, save!.material, group);
  expect(save!.material.uniforms.opacity!.value).toBe(1);
  expect(save!.material.uniforms.brightnessGain!.value).toBe(1);
  expect(zone.toArray()).toEqual([0, 0, 0, 0]);
  bursts.dispose();
});

it("releases all baked sprites and restores the renderer if startup warming fails", () => {
  const scene = new Scene();
  const { renderer, previous, render, setRenderTarget } = rendererFixture();
  const target = new WebGLRenderTarget();
  const dispose = vi.spyOn(target, "dispose");
  vi.mocked(renderNeonTextSprite).mockReturnValueOnce(target);
  render.mockImplementationOnce(() => {
    throw new Error("Warmup failed");
  });
  expect(() => createTextPixelBursts(renderer, scene, ["SAVE!"])).toThrow("Warmup failed");
  expect(dispose).toHaveBeenCalledOnce();
  expect(scene.children).toHaveLength(0);
  expect(setRenderTarget).toHaveBeenLastCalledWith(previous, 2, 1);
});

it("fades in, reaches single-pixel cells before enlarging and caps the rush at 12×", () => {
  const scene = new Scene();
  const { renderer } = rendererFixture();
  const bursts = createTextPixelBursts(renderer, scene, ["SAVE!"]);
  bursts.emit("SAVE!", new Vector3(), 0xff8c6a);
  const mesh = scene.children[0] as Mesh<InstancedBufferGeometry, ShaderMaterial>;
  const { magnification, pixelMix, opacity } = mesh.material.uniforms;
  const initialScale = magnification!.value as number;
  expect([pixelMix!.value, opacity!.value]).toEqual([0, 0]);
  bursts.update(0.08, false);
  expect(opacity!.value).toBeGreaterThan(0);
  expect(opacity!.value).toBeLessThan(1);
  expect(pixelMix!.value).toBe(0);

  bursts.update(0.12, false);
  expect(opacity!.value).toBe(1);
  expect(pixelMix!.value).toBeGreaterThan(0);
  expect(pixelMix!.value).toBeLessThan(1);
  bursts.update(0.08, false);
  expect(pixelMix!.value).toBe(1);
  const small = magnification!.value as number;
  expect(small).toBeLessThan(1);
  bursts.update(0.2, false);
  const medium = magnification!.value as number;
  bursts.update(0, false);
  expect(magnification!.value).toBe(medium);
  bursts.update(0.2, false);
  const large = magnification!.value as number;
  expect(large - medium).toBeGreaterThan(medium - small);
  bursts.update(0.84, false);
  expect(magnification!.value).toBeLessThan(8);
  expect(opacity!.value).toBe(1);
  bursts.update(0.18, false);
  expect(magnification!.value).toBeGreaterThan(8);
  expect(magnification!.value).toBeLessThan(12);
  expect(opacity!.value).toBeGreaterThan(0);
  expect(opacity!.value).toBeLessThan(1);
  bursts.update(0.099, false);
  expect(magnification!.value).toBeCloseTo(12, 1);
  bursts.update(0.011, false);
  expect(mesh.visible).toBe(false);
  bursts.emit("SAVE!", new Vector3(), 0xff8c6a);
  expect([magnification!.value, pixelMix!.value, opacity!.value]).toEqual([initialScale, 0, 0]);
  bursts.dispose();
});
