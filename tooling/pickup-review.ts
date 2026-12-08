import { createViewport } from "../apps/web/src/rendering/viewport";
import { createMatch, stepMatch } from "../apps/web/src/simulation/match";
import { FIXED_DT, type PlayerCount } from "../apps/web/src/simulation/arena";
import { DEFAULT_OPTIONS, type PowerPickup } from "../apps/web/src/simulation/types";
import { gravityRadius } from "../apps/web/src/simulation/gravity-warp";
import { angleDifference, angleOf } from "../apps/web/src/simulation/vector";
export function renderPickupReview(
  container: HTMLElement,
  count: PlayerCount,
  width = 1280,
  height = 900,
  kind?: PowerPickup,
) {
  container.style.cssText = `width:${width}px;height:${height}px;position:relative`;
  const gravity = kind === "gravity-warp";
  const ballSpeed = gravity ? 14 : DEFAULT_OPTIONS.ballSpeed;
  const options = { ...DEFAULT_OPTIONS, humanSeat: 0, ballSpeed };
  let state = createMatch(2026, count);
  state.phase = "playing";
  state.supplies = [{ id: 0, age: 1, position: { x: 0, y: 0 }, ...(kind ? { kind } : {}) }];
  Object.assign(state.balls[0]!, {
    phase: "active",
    striker: 0,
    position: { x: -1, y: 0 },
    velocity: { x: ballSpeed, y: 0 },
    spin: 0,
  });
  const radius = gravity ? gravityRadius(state.arena) : 0;
  const view = createViewport(container, 0, state.arena);
  let tick = 0,
    collections = 0,
    activation: PowerPickup | undefined,
    clearFlyby = gravity,
    returnAngle: number | undefined,
    peakTurn = 0,
    peakTurnAfterReturn = 0,
    peakSpin = 0;
  const draw = (dt: number) =>
    view.render(state, dt, {
      humanSeat: 0,
      preview: false,
      slowdown: false,
      reducedEffects: false,
      quality: "high",
      menu: { mode: "hidden", count, elapsed: 0, reduced: false },
    });
  draw(0);
  return {
    frame(time: number) {
      while (tick < Math.round(time * 120)) {
        state = stepMatch(state, undefined, options);
        collections += state.events.filter((e) => e.type === "collection").length;
        const activated = state.events.find((e) => e.type === "powerup");
        activation ??= activated?.power;
        if (activated?.power === "gravity-warp" && activated.impact)
          returnAngle = angleOf(activated.impact.outgoing);
        const shot = state.balls.find((ball) => ball.id === 0);
        if (clearFlyby && shot && returnAngle !== undefined) {
          clearFlyby = !state.events.some((event) => event !== activated && event.ballId === 0);
          if (clearFlyby) {
            const heading = angleOf(shot.velocity);
            // The centred pickup contact would ordinarily rebound straight back along -X.
            peakTurn = Math.max(peakTurn, Math.abs(angleDifference(heading, Math.PI)));
            peakTurnAfterReturn = Math.max(
              peakTurnAfterReturn,
              Math.abs(angleDifference(heading, returnAngle)),
            );
            peakSpin = Math.max(peakSpin, Math.abs(shot.spin ?? 0));
          }
        }
        draw(FIXED_DT);
        tick++;
      }
      return {
        count,
        time,
        collections,
        activation,
        balls: state.balls.length,
        shield: Boolean(state.players[0]!.pickupShieldUntil),
        gravity: Boolean(state.pickups?.gravity),
        ...(gravity ? { radius, peakTurn, peakTurnAfterReturn, peakSpin } : {}),
        health: state.players[0]!.health.filter(Boolean).length,
        collisionCaps: state.stats.collisionCaps,
      };
    },
    dispose: () => view.dispose(),
  };
}
