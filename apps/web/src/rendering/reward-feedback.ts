import { Vector3, type PerspectiveCamera, type Scene, type WebGLRenderer } from "three";
import type { MatchState } from "../simulation/types";
import { LEVEL_START_TEXT, levelStartCue } from "../session/level-start-cue";
import { NEON_TEXT_GLYPH_PIXELS } from "./neon-text-sprite";
import { mobileMenuLayout } from "./mobile-menu-layout";
import type { SceneMenuState } from "./scene-menu";
import { createTextPixelBursts, VICTORY_TEXT_DURATION } from "./text-pixel-bursts";
import { TEXT_PIXEL_WORLD_SIZE } from "./text-pixel-shader";

const CUE_COLOURS = { "3": 0xffb763, "2": 0xff996a, "1": 0xff765f, "GO!": 0xa5ffad } as const;

/** Shared preloaded text for the opening cue, gameplay rewards and victory. */
export function createRewardFeedback(renderer: WebGLRenderer, scene: Scene) {
  const bursts = createTextPixelBursts(renderer, scene, [...LEVEL_START_TEXT, "YOU WIN"]);
  const anchor = new Vector3();
  let introSeen = false;
  return {
    showRoundCue(
      state: Pick<MatchState, "phase" | "countdown" | "elapsed">,
      menu: SceneMenuState,
      camera: PerspectiveCamera,
      width: number,
      height: number,
    ) {
      if (menu.mode === "title" || state.phase === "finished") introSeen = false;
      else if (menu.mode === "level" && state.phase === "countdown") introSeen = true;
      const victory =
        menu.mode === "victory" &&
        state.phase === "finished" &&
        !menu.reduced &&
        menu.elapsed < VICTORY_TEXT_DURATION;
      const countdown =
        introSeen &&
        !menu.settings?.open &&
        (menu.mode === "level" || (menu.mode === "hidden" && state.phase === "playing"))
          ? levelStartCue(state.phase, state.countdown, state.elapsed)
          : null;
      const cue = victory ? { text: "YOU WIN" as const, age: menu.elapsed } : countdown;
      if (!cue || menu.settings?.open) {
        bursts.showTimed(null);
        return;
      }
      // Inverse projection keeps the cue on the screen anchor through arena framing.
      const displayHeight = Math.max(
        1,
        victory
          ? Math.min(
              140,
              height * 0.18,
              (width * 0.98 * NEON_TEXT_GLYPH_PIXELS) / bursts.spriteWidth("YOU WIN"),
            )
          : Math.min(90, height * 0.12, width * 0.155),
      );
      const glyphHeight = NEON_TEXT_GLYPH_PIXELS * TEXT_PIXEL_WORLD_SIZE;
      const depth =
        (glyphHeight * camera.projectionMatrix.elements[5]! * height) / (2 * displayHeight);
      const centreY = victory
        ? 1 - (2 * mobileMenuLayout(width, height, true).title.y) / height
        : 0;
      anchor.set(0, centreY, 0).applyMatrix4(camera.projectionMatrixInverse);
      anchor.multiplyScalar(depth / -anchor.z).applyMatrix4(camera.matrixWorld);
      bursts.showTimed({
        ...cue,
        position: anchor,
        colour: cue.text === "YOU WIN" ? 0xffcf79 : CUE_COLOURS[cue.text],
        motion: cue.text === "YOU WIN" ? "victory" : cue.text === "GO!" ? "go" : "countdown",
        still: menu.reduced,
      });
    },
    update: bursts.update,
    reset() {
      introSeen = false;
      bursts.reset();
    },
    dispose: bursts.dispose,
  };
}
