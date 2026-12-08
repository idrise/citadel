import {
  Box3,
  Color,
  HalfFloatType,
  LinearFilter,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  OrthographicCamera,
  RGBAFormat,
  Scene,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import { disposeScene } from "./dispose-scene";
import { createNeonLettering } from "./neon-lettering";

export const NEON_TEXT_GLYPH_PIXELS = 17;
export const NEON_LABEL_GLYPH_PIXELS = 48;

/** Capture the game's actual lettering into a small, linear HDR sprite.
 * White emission lets the same sprite be tinted by any reward without another capture. */
export function renderNeonTextSprite(
  renderer: WebGLRenderer,
  text: string,
  labelGlyphPixels?: number,
) {
  const scene = new Scene();
  // Keep the bevel's emissive strokes proportionate when a large title is supersampled.
  const strokeScale = Math.max(1, (labelGlyphPixels ?? NEON_TEXT_GLYPH_PIXELS) / 128);
  const lettering = createNeonLettering(text, 0.75, 0xffffff, strokeScale);
  const label = labelGlyphPixels !== undefined;
  const glyphMesh = lettering.children[0];
  if (label && glyphMesh instanceof Mesh && glyphMesh.material instanceof MeshStandardMaterial)
    glyphMesh.material.emissiveIntensity = 0.55;
  scene.add(lettering);
  const bounds = new Box3().setFromObject(lettering);
  const size = bounds.getSize(new Vector3());
  const glyphPixels = labelGlyphPixels ?? NEON_TEXT_GLYPH_PIXELS;
  const padding = label ? Math.ceil(glyphPixels / 8) : 2;
  const pixelSize = size.y / glyphPixels;
  const width = Math.ceil(size.x / pixelSize) + padding * 2;
  const height = glyphPixels + padding * 2;
  const halfWidth = (width * pixelSize) / 2;
  const halfHeight = (height * pixelSize) / 2;
  const camera = new OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, 0.1, 4);
  camera.position.z = 2;
  const target = new WebGLRenderTarget(width, height, {
    format: RGBAFormat,
    type: HalfFloatType,
    minFilter: label ? LinearFilter : NearestFilter,
    magFilter: label ? LinearFilter : NearestFilter,
  });
  const previous = renderer.getRenderTarget();
  const face = renderer.getActiveCubeFace();
  const mip = renderer.getActiveMipmapLevel();
  const clear = renderer.getClearColor(new Color());
  const alpha = renderer.getClearAlpha();
  try {
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
  } catch (error) {
    target.dispose();
    throw error;
  } finally {
    renderer.setRenderTarget(previous, face, mip);
    renderer.setClearColor(clear, alpha);
    disposeScene(scene);
  }
  return target;
}
