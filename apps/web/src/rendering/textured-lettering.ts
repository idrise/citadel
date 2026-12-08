import {
  Color,
  DoubleSide,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  type WebGLRenderer,
} from "three";
import { createNeonLettering } from "./neon-lettering";
import { NEON_LABEL_GLYPH_PIXELS, renderNeonTextSprite } from "./neon-text-sprite";

export type CreateLettering = (
  text: string,
  height?: number,
  colour?: number,
  gain?: number,
) => Group;

/** Bake the neon alphabet when the label changes and draw its fill and dark outline in one pass. */
export function createTexturedLettering(
  renderer?: WebGLRenderer,
  glyphPixels = NEON_LABEL_GLYPH_PIXELS,
  bloomGain = 0,
): CreateLettering {
  if (!renderer) return (text, height, colour) => createNeonLettering(text, height, colour);

  return (text, height = 1, colour = 0x88e9ff, gain = 1) => {
    const target = renderNeonTextSprite(renderer, text, glyphPixels);
    const pixelSize = height / glyphPixels;
    const outlinePixels = (3.5 * glyphPixels) / NEON_LABEL_GLYPH_PIXELS;
    const geometry = new PlaneGeometry(target.width * pixelSize, target.height * pixelSize);
    const material = new ShaderMaterial({
      name: "NeonTexturedLabel",
      uniforms: {
        sprite: { value: target.texture },
        outlineStep: {
          value: new Vector2(outlinePixels / target.width, outlinePixels / target.height),
        },
        tint: { value: new Color(colour).multiplyScalar(gain) },
        opacity: { value: 1 },
        bloomGain: { value: bloomGain },
      },
      vertexShader: `
        varying vec2 spriteUv;
        void main() {
          spriteUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 spriteUv;
        uniform sampler2D sprite;
        uniform vec2 outlineStep;
        uniform vec3 tint;
        uniform float opacity;
        uniform float bloomGain;
        void main() {
          vec4 glyph = texture2D(sprite, spriteUv);
          float outline = glyph.a;
          for (int i = 0; i < 8; ++i) {
            float angle = float(i) * 0.78539816;
            vec2 offset = vec2(cos(angle), sin(angle)) * outlineStep;
            outline = max(outline, texture2D(sprite, spriteUv + offset).a);
          }
          float alpha = max(glyph.a, 0.94 * outline);
          if (alpha < 0.04) discard;
          // The capture already weights RGB by glyph coverage. Only its lit strokes feed bloom.
          float peak = glyph.r / max(glyph.a, 0.0001);
          float emission = smoothstep(0.62, 1.4, peak);
          vec3 ink = glyph.rgb * tint * (1.0 + bloomGain * emission);
          ink += vec3(0.004, 0.008, 0.018) * (alpha - glyph.a);
          gl_FragColor = vec4(ink / alpha, alpha * opacity);
          #include <colorspace_fragment>
          #include <premultiplied_alpha_fragment>
        }
      `,
      transparent: true,
      premultipliedAlpha: true,
      side: DoubleSide,
      forceSinglePass: true,
      toneMapped: false,
    });
    material.addEventListener("dispose", () => target.dispose());
    const group = new Group();
    group.name = `neon-text:${text}`;
    group.userData.text = text;
    group.add(new Mesh(geometry, material));
    return group;
  };
}
