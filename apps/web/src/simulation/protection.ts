import type { PlayerState } from "./types";
import { pickupShieldActive } from "./pickup-shield";
export const CONTAINER_PROTECTION_SECONDS = 2;
/** Absolute playing-time deadline; paused/countdown time never advances it. */
export function postDamageProtected(player: PlayerState, at: number): boolean {
  return (
    player.protectedUntil !== undefined &&
    player.health.some(Boolean) &&
    player.protectedUntil - at > 1e-9
  );
}

export function containersProtected(player: PlayerState, at: number): boolean {
  return pickupShieldActive(player, at) || postDamageProtected(player, at);
}
