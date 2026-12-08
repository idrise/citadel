import {
  Color,
  Group,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NearestFilter,
  RGBAFormat,
  ShaderMaterial,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import { expect, it, vi } from "vite-plus/test";
import { renderNeonTextSprite } from "./neon-text-sprite";
import { createTexturedLettering } from "./textured-lettering";
import { createLevelIntro } from "./level-intro";
import { createArena } from "../simulation/arena";
import { disposeScene } from "./dispose-scene";

function fixture() {
  const previous = new WebGLRenderTarget(64, 32);
  const render = vi.fn<WebGLRenderer["render"]>();
  const setRenderTarget = vi.fn<WebGLRenderer["setRenderTarget"]>();
  const setClearColor = vi.fn<WebGLRenderer["setClearColor"]>();
  const renderer = {
    render,
    setRenderTarget,
    setClearColor,
    clear: vi.fn(),
    getRenderTarget: () => previous,
    getActiveCubeFace: () => 3,
    getActiveMipmapLevel: () => 1,
    getClearColor: (out: Color) => out.setHex(0x101010),
    getClearAlpha: () => 0.75,
  } as unknown as WebGLRenderer;
  return { previous, renderer, render, setRenderTarget, setClearColor };
}

it("rasterises the procedural lettering into a nearest-filtered HDR render target", () => {
  const { previous, renderer, render, setRenderTarget, setClearColor } = fixture();
  const sprite = renderNeonTextSprite(renderer, "SAVE!");
  const [scene] = render.mock.calls[0]!;
  expect(scene.getObjectByName("neon-text:SAVE!")?.getObjectByName("feature-edges")).toBeDefined();
  expect(sprite.width / sprite.height).toBeCloseTo(2.9, 1);
  expect(sprite.texture.type).toBe(HalfFloatType);
  expect(sprite.texture.format).toBe(RGBAFormat);
  expect(sprite.texture.minFilter).toBe(NearestFilter);
  expect(sprite.texture.magFilter).toBe(NearestFilter);
  expect(setRenderTarget.mock.calls).toEqual([[sprite], [previous, 3, 1]]);
  expect(setClearColor.mock.calls).toEqual([
    [0x000000, 0],
    [new Color(0x101010), 0.75],
  ]);
  sprite.dispose();
  previous.dispose();
});

it("uses a filtered capture and dark outline for the world briefing and releases it on a level change", () => {
  const { previous, renderer, render, setRenderTarget } = fixture();
  const root = new Group();
  const intro = createLevelIntro(root, createTexturedLettering(renderer));
  const arena = createArena(4);
  intro.update(8, 0.8, arena, 0, false);
  const label = intro.root.getObjectByName("neon-text:LEVEL 08")!;
  const mesh = label.children[0] as Mesh;
  const material = mesh.material as ShaderMaterial;
  const target = setRenderTarget.mock.calls[0]![0] as WebGLRenderTarget;
  expect(material.name).toBe("NeonTexturedLabel");
  expect(material.uniforms.sprite!.value).toBe(target.texture);
  expect(material.uniforms.outlineStep!.value.y).toBeGreaterThan(0);
  expect(target.texture.minFilter).toBe(LinearFilter);
  expect(target.height).toBe(60);
  const baked = render.mock.calls.length;
  const release = vi.spyOn(target, "dispose");
  intro.update(8, 0.7, arena, 0, false);
  expect(render).toHaveBeenCalledTimes(baked);
  expect(release).not.toHaveBeenCalled();
  intro.update(9, 0.8, arena, 0, false);
  expect(release).toHaveBeenCalledOnce();
  expect(intro.root.getObjectByName("neon-text:LEVEL 09")).toBeDefined();
  disposeScene(root);
  previous.dispose();
});

it("restores the renderer if capturing the sprite fails", () => {
  const { previous, renderer, render, setRenderTarget, setClearColor } = fixture();
  render.mockImplementationOnce(() => {
    throw new Error("Capture failed");
  });
  expect(() => renderNeonTextSprite(renderer, "SAVE!")).toThrow("Capture failed");
  expect(setRenderTarget).toHaveBeenLastCalledWith(previous, 3, 1);
  expect(setClearColor).toHaveBeenLastCalledWith(new Color(0x101010), 0.75);
  previous.dispose();
});
