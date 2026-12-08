import {
  Group,
  MathUtils,
  Mesh,
  ShaderMaterial,
  Vector3,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from "three";
import { disposeScene } from "./dispose-scene";
import { mobileMenuLayout } from "./mobile-menu-layout";
import { NEON_TEXT_GLYPH_PIXELS } from "./neon-text-sprite";
import type { SceneMenuState } from "./scene-menu";
import { createTextPixelBursts } from "./text-pixel-bursts";
import { TEXT_PIXEL_WORLD_SIZE } from "./text-pixel-shader";
import { createTexturedLettering } from "./textured-lettering";
import { START_TRANSITION_SECONDS } from "./title-transition";

const TITLES = ["YOU WIN", "FAILED", "DEMOTED"] as const;
type ResultTitle = (typeof TITLES)[number];
const RESULT_GLYPH_PIXELS = 256;
const GLYPH_HEIGHT = NEON_TEXT_GLYPH_PIXELS * TEXT_PIXEL_WORLD_SIZE;
const RESULT_BLOOM_GAIN = 0.65;
const VICTORY_ENTRANCE_SECONDS = 0.3;
const VICTORY_SPARKS_START = 0.78;
const VICTORY_PULSE_SCALE = 0.08;
const COLOURS = {
  "YOU WIN": 0xffcf79,
  FAILED: 0xff8e78,
  DEMOTED: 0xffab83,
} satisfies Record<ResultTitle, number>;

function resultTitle(menu: SceneMenuState, demotedTo: number | undefined): ResultTitle | null {
  if (menu.settings?.open) return null;
  if (menu.mode === "victory") return "YOU WIN";
  if (menu.mode !== "defeat" && menu.mode !== "spectating") return null;
  return demotedTo === undefined ? "FAILED" : "DEMOTED";
}

/** A foreground result holds at a fixed depth until the title or next briefing takes over. */
export function createResultText(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
  const pixels = createTextPixelBursts(renderer, scene, TITLES, 0);
  const createLabel = createTexturedLettering(renderer, RESULT_GLYPH_PIXELS, RESULT_BLOOM_GAIN);
  const headings = new Group();
  headings.name = "result-headings";
  function addLabel(text: string, height: number, colour: number) {
    const label = createLabel(text, height, colour);
    const face = label.children[0] as Mesh;
    const material = face.material as ShaderMaterial;
    label.visible = false;
    face.renderOrder = 1;
    material.depthWrite = false;
    headings.add(label);
    return { label, material };
  }
  const labels = new Map(
    TITLES.map((title) => [title, addLabel(title, GLYPH_HEIGHT, COLOURS[title])]),
  );
  scene.add(headings);
  const position = new Vector3();
  let text: ResultTitle | null = null;
  let approach = 0;
  let victoryAge = 0;
  let destination: (ReturnType<typeof addLabel> & { level: number }) | undefined;
  return {
    update(menu: SceneMenuState, dt: number, width: number, height: number) {
      if (text) labels.get(text)!.label.visible = false;
      if (destination) destination.label.visible = false;
      if (text === "YOU WIN" && menu.mode === "victory" && menu.settings?.open) {
        pixels.showHeld(null);
        return;
      }
      const demotedTo = menu.demotion?.from === menu.level ? menu.demotion?.to : undefined;
      const title = resultTitle(menu, demotedTo);
      const advance = Math.max(0, dt) / START_TRANSITION_SECONDS;
      if (title) {
        if (title !== text) approach = 0;
        text = title;
        const rise = title === "YOU WIN" ? Math.max(0, dt) / VICTORY_ENTRANCE_SECONDS : advance;
        approach = menu.reduced ? 1 : Math.min(1, approach + rise);
        if (title === "DEMOTED" && demotedTo !== undefined && destination?.level !== demotedTo) {
          if (destination) {
            headings.remove(destination.label);
            disposeScene(destination.label);
          }
          destination = {
            level: demotedTo,
            ...addLabel(
              `TO LEVEL ${String(demotedTo).padStart(2, "0")}`,
              GLYPH_HEIGHT * 0.42,
              COLOURS.DEMOTED,
            ),
          };
          destination.label.position.y = -GLYPH_HEIGHT * 0.88;
        }
      } else if (
        !menu.reduced &&
        !menu.settings?.open &&
        (menu.mode === "title" || (menu.mode === "level" && text !== "DEMOTED"))
      ) {
        approach = Math.max(0, approach - advance);
      } else {
        approach = 0;
      }
      if (!text || approach <= 0.001 || width <= 40 || height <= 0) {
        if (!title) text = null;
        pixels.showHeld(null);
        return;
      }

      const { title: placement } = mobileMenuLayout(width, height, true);
      const victory = text === "YOU WIN";
      if (victory) victoryAge = title ? menu.elapsed : victoryAge + Math.max(0, dt);
      const pulse =
        victory && !menu.reduced
          ? MathUtils.smoothstep(victoryAge, 0.26, VICTORY_SPARKS_START) *
            (1 - MathUtils.smoothstep(victoryAge, VICTORY_SPARKS_START, 1.16))
          : 0;
      const widthLimit =
        text === "FAILED"
          ? Math.min(520, width * 0.82, height * 0.78)
          : Math.min(720, height * 1.05);
      const displayWidth =
        (Math.min(width - 40, widthLimit) * (1 + VICTORY_PULSE_SCALE * pulse)) /
        (victory ? 1 + VICTORY_PULSE_SCALE : 1);
      const worldWidth = pixels.spriteWidth(text) * TEXT_PIXEL_WORLD_SIZE;
      const depth =
        (worldWidth * camera.projectionMatrix.elements[0]! * width) / (2 * displayWidth);
      const travel = MathUtils.smootherstep(approach, 0, 1);
      const distance = depth * MathUtils.lerp(3.2, 1, travel);
      // Aim the exit above the incoming title or briefing as the glyphs recede.
      const retreat = title ? 0 : 1 - approach;
      position.set((2 * placement.x) / width, 1 - (2 * placement.y) / height + 0.45 * retreat, 0);
      position.applyMatrix4(camera.projectionMatrixInverse);
      position.multiplyScalar(distance / -position.z).applyMatrix4(camera.matrixWorld);
      const opacity = MathUtils.smoothstep(approach, 0, title ? 0.48 : 0.95);
      const solid = victory ? 1 : MathUtils.smoothstep(approach, 0.62, 0.96);
      const { label, material } = labels.get(text)!;
      headings.position.copy(position);
      headings.quaternion.copy(camera.quaternion);
      label.visible = solid > 0;
      material.uniforms.opacity!.value = opacity * solid;
      if (victory) material.uniforms.bloomGain!.value = RESULT_BLOOM_GAIN + 0.7 * pulse;
      if (text === "DEMOTED" && destination) {
        destination.label.visible = label.visible;
        destination.material.uniforms.opacity!.value = opacity * solid;
      }
      if (victory) {
        const scatterAge = menu.reduced ? 0 : victoryAge - VICTORY_SPARKS_START;
        // Let the pixels separate from the letters before lighting the sparks.
        const sparkOpacity =
          MathUtils.smoothstep(scatterAge, 0.035, 0.18) *
          (1 - MathUtils.smoothstep(scatterAge, 0.58, 1.18));
        pixels.showHeld({
          text,
          position,
          colour: COLOURS[text],
          opacity: opacity * sparkOpacity,
          pixelMix: 1,
          brightnessGain: 1,
          scatterAge: Math.max(0, scatterAge),
        });
      } else {
        pixels.showHeld({
          text,
          position,
          colour: COLOURS[text],
          opacity: opacity * (1 - solid),
          pixelMix: 0.92 * (1 - travel),
          brightnessGain: MathUtils.lerp(1, 0.35, travel),
        });
      }
    },
    dispose() {
      pixels.dispose();
      scene.remove(headings);
      disposeScene(headings);
    },
  };
}
