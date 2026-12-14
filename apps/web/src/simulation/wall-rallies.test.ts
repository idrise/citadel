import { it, expect } from "vite-plus/test";
import { advanceBall } from "./ball";
import { createMatch } from "./match";
import { resolveLevel } from "./levels";
import { FIXED_DT } from "./arena";
import { DEFAULT_OPTIONS } from "./types";
it.each([2, 4, 5, 6, 8, 16] as const)(
  "returns centre launches to a stationary defence within six banks on %i-seat courts",
  (playerCount) => {
    for (const arenaShape of [
      "classic",
      "rounded",
      "wide",
      "faceted",
      "compact",
      "spacious",
    ] as const)
      for (let degree = 0; degree < 180; degree += 15) {
        const state = createMatch(7, playerCount, 3, 7, {
          ...resolveLevel(1),
          playerCount,
          arenaShape,
        });
        state.phase = "playing";
        const b = state.balls[0]!,
          a = (degree * Math.PI) / 180;
        Object.assign(b, {
          phase: "active",
          position: { x: 0, y: 0 },
          velocity: { x: 24 * Math.cos(a), y: 24 * Math.sin(a) },
          spin: 0,
        });
        const angles = state.players.map((p) => p.angle),
          pieces = state.players.map((p) => p.pieces.map((v) => v.position));
        let banks = 0,
          contact = false;
        for (let tick = 0; tick < 16 / FIXED_DT; tick++) {
          state.events = [];
          state.elapsed += FIXED_DT;
          advanceBall(state, b, angles, FIXED_DT, DEFAULT_OPTIONS, pieces);
          banks += state.events.filter((e) => e.type === "wall").length;
          if (state.events.some((e) => e.type === "paddle" || e.type === "damage")) {
            contact = true;
            break;
          }
        }
        const label = arenaShape + " at " + degree + " degrees";
        expect(contact, label).toBe(true);
        expect(banks, label).toBeLessThanOrEqual(6);
        expect(state.stats.collisionCaps, label).toBe(0);
      }
  },
  15000,
);
