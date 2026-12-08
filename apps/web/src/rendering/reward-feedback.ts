import { Vector2, Vector3, type PerspectiveCamera, type Scene, type WebGLRenderer } from "three";
import {
  ARENA,
  batHalfAngle,
  batRadius,
  fortress,
  railPosition,
  type ArenaGeometry,
} from "../simulation/arena";
import { alive, type GameEvent, type MatchState } from "../simulation/types";
import type { Vec2 } from "../simulation/vector";
import { LEVEL_START_TEXT, levelStartCue } from "../session/level-start-cue";
import { NEON_TEXT_GLYPH_PIXELS } from "./neon-text-sprite";
import { mobileMenuLayout } from "./mobile-menu-layout";
import { SEATS } from "./palette";
import type { SceneMenuState } from "./scene-menu";
import { createTextPixelBursts, VICTORY_TEXT_DURATION } from "./text-pixel-bursts";
import { TEXT_PIXEL_WORLD_SIZE } from "./text-pixel-shader";

const SUPPLY_COLOUR = 0xd7f783;
const CUE_COLOURS = { "3": 0xffb763, "2": 0xff996a, "1": 0xff765f, "GO!": 0xa5ffad } as const;

/** Shared preloaded text for the opening cue, gameplay rewards and victory. */
export function createRewardFeedback(renderer: WebGLRenderer, scene: Scene) {
  const bursts = createTextPixelBursts(renderer, scene, [
    "SAVE!",
    "NICE!",
    "+1",
    ...LEVEL_START_TEXT,
    "YOU WIN",
  ]);
  const anchor = new Vector3();
  const batClearance = { centre: new Vector3(), radii: new Vector2() };
  const impactAppearance = { opacity: 0.56, clearance: batClearance };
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
    impact(
      event: GameEvent,
      humanSeat: number,
      { arena, players }: Pick<MatchState, "arena" | "players">,
      reduced: boolean,
    ) {
      if (reduced) return;
      let text: "SAVE!" | "NICE!";
      let position = event.position;
      if (event.type === "paddle" && event.savedPiece !== undefined && event.seat === humanSeat) {
        text = "SAVE!";
      } else if (
        event.type === "damage" &&
        event.seat !== humanSeat &&
        event.attackerSeat === humanSeat
      ) {
        text = "NICE!";
        // Start where a ball would meet the front centre of the local bat.
        position = railPosition(
          humanSeat,
          players[humanSeat]!.angle,
          ARENA.railRadius + ARENA.paddleThickness / 2 + ARENA.ballRadius,
          arena,
        );
      } else {
        return;
      }
      const direction = fortress(humanSeat, arena).direction;
      anchor.set(
        position.x + Math.cos(direction) * 1.1,
        2.75,
        position.y + Math.sin(direction) * 1.1,
      );
      bursts.emit(text, anchor, SEATS[humanSeat]!.colour, "rush", impactAppearance);
    },
    supply(
      position: Vec2,
      seat: number,
      arena: ArenaGeometry,
      humanSeat: number,
      reduced: boolean,
    ) {
      const own = seat === humanSeat;
      const direction = fortress(seat, arena).direction;
      // Give the player's supply award its own anchor beside the fortress so it
      // stays distinct from a save above the bat, even when both occur together.
      const sideways = own ? 1.45 : 0;
      anchor.set(
        position.x + Math.cos(direction) * 0.9 - Math.sin(direction) * sideways,
        2.8,
        position.y + Math.sin(direction) * 0.9 + Math.cos(direction) * sideways,
      );
      bursts.emit(
        "+1",
        anchor,
        own ? SUPPLY_COLOUR : SEATS[seat]!.colour,
        reduced ? "stationary" : own ? "award" : "compact",
      );
    },
    update(
      dt: number,
      reduced: boolean,
      state: Pick<MatchState, "arena" | "players">,
      seat: number,
    ) {
      const player = state.players[seat];
      if (!reduced && player && alive(player)) {
        const radius = batRadius(state.arena);
        const halfAngle = batHalfAngle(state.arena);
        const centreRadius = ARENA.railRadius - (radius * (1 - Math.cos(halfAngle))) / 2;
        const centre = railPosition(seat, player.angle, centreRadius, state.arena);
        batClearance.centre.set(centre.x, 0.52, centre.y);
        // Leave space around the bat for the blur from the nearby blooming pixels.
        batClearance.radii.set(radius * Math.sin(halfAngle) + 0.65, 1.15);
      } else {
        batClearance.radii.set(0, 0);
      }
      bursts.update(dt, reduced);
    },
    reset() {
      introSeen = false;
      bursts.reset();
    },
    dispose: bursts.dispose,
  };
}
