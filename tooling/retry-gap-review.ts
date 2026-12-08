import { createViewport } from "../apps/web/src/rendering/viewport";
import { createMatch } from "../apps/web/src/simulation/match";
import { fortress, type PlayerCount } from "../apps/web/src/simulation/arena";
import { levelDifficulty } from "../apps/web/src/simulation/difficulty";
import type { SceneMenuState } from "../apps/web/src/rendering/scene-menu";

/** Authored wall reach and spectator poses. */
export function renderRetryGapReview(
  container: HTMLElement,
  count: PlayerCount,
  mode: "gap" | "spectator",
  width = 1280,
  height = 900,
) {
  container.style.cssText = `width:${width}px;height:${height}px;position:relative`;
  const state = createMatch(8, count, 3, 8, levelDifficulty(1));
  state.phase = "playing";
  state.balls = [];
  state.players.forEach((p) => {
    const home = fortress(p.id, state.arena);
    p.angle = home.direction + home.angleLimits![1];
  });
  const spectator = mode === "spectator";
  if (spectator) state.players[0]!.health.fill(false);
  const view = createViewport(container, 0, state.arena);
  function draw(mode: SceneMenuState["mode"], elapsed = 0, dt = 0) {
    view.render(state, dt, {
      humanSeat: 0,
      preview: false,
      slowdown: false,
      reducedEffects: false,
      quality: "high",
      menu: { mode, count, level: 5, bestLevel: 5, elapsed, reduced: false },
    });
  }
  draw(spectator ? "spectating" : "hidden");
  return {
    settle(elapsed: number, dt = 0) {
      state.phase = "finished";
      state.winner = 1;
      draw("defeat", elapsed, dt);
    },
    summary: () => ({
      count,
      mode,
      board: state.arena.count,
    }),
    dispose: () => view.dispose(),
  };
}
