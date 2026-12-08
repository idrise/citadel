import { isPlayerCount, type PlayerCount } from "./player-count";
export {
  MIN_PLAYERS,
  MAX_PLAYERS,
  PLAYER_COUNTS,
  isPlayerCount,
  type PlayerCount,
} from "./player-count";
import { arenaVariant, type ArenaShape } from "./arena-variant";
import { healthFormation } from "./health-layout";
import { add, angleDifference, clamp, scale, unit, type Vec2 } from "./vector";

import { ARENA } from "./arena-tuning";
import { fitDefenceLimits } from "./defence-limits";
import { BAT_PROFILES, profileHalfAngle, type BatProfile } from "./bat-profile";
export { ARENA, FIXED_DT, MAX_BALLS } from "./arena-tuning";
export function arenaSeatCount(players: PlayerCount): ArenaGeometry["count"] {
  return players === 3 ? 4 : players;
}

export interface ArenaGeometry {
  /** Board capacity includes the vacant corner of a square with three players. */
  count: Exclude<PlayerCount, 3>;
  variant?: ArenaShape;
  batHalfAngle?: number;
  batProfile?: BatProfile;
  vertices: Vec2[];
  fortresses: Fortress[];
}
export interface Fortress {
  id: number;
  anchor: Vec2;
  direction: number;
  halfAngle: number;
  angleLimits?: readonly [number, number];
  pieces: Vec2[];
}

/** Board dimensions vary by capacity and shape. Defenders share the same rail and piece dimensions. */
export function createArena(
  players: PlayerCount = 4,
  ids: number[] = Array.from({ length: players }, (_, i) => i),
  rotation = 0,
  batScale = 1,
  variant: ArenaShape = "classic",
  batProfile: BatProfile = "standard",
): ArenaGeometry {
  if (!isPlayerCount(players) || ids.length !== players || new Set(ids).size !== players)
    throw new Error("Arena needs 2–16 distinct seats");
  const count = arenaSeatCount(players);
  const rotate = (point: Vec2): Vec2 => ({
    x: point.x * Math.cos(rotation) - point.y * Math.sin(rotation),
    y: point.x * Math.sin(rotation) + point.y * Math.cos(rotation),
  });
  const size =
    (count === 2 ? 1.15 : 1) * (variant === "compact" ? 0.9 : variant === "spacious" ? 1.12 : 1);
  const radius = (count === 5 ? 14 : 15 + Math.max(0, count - 6) * 1.1) * size;
  const anchors =
    count === 2
      ? [
          { x: 0, y: 11 * size },
          { x: 0, y: -11 * size },
        ].map(rotate)
      : Array.from({ length: count }, (_, i) => {
          if (count === 4)
            return rotate(
              scale(
                [
                  { x: -1, y: 1 },
                  { x: 1, y: 1 },
                  { x: 1, y: -1 },
                  { x: -1, y: -1 },
                ][i]!,
                ARENA.halfSize * size,
              ),
            );
          const angle = (Math.PI * 3) / 4 - (i * Math.PI * 2) / count;
          return rotate(scale(unit(angle), radius));
        });
  const vertices =
    count === 2
      ? [
          { x: -6, y: 11 },
          { x: 6, y: 11 },
          { x: 6, y: -11 },
          { x: -6, y: -11 },
        ].map((p) => rotate(scale(p, size)))
      : anchors.map((p) => ({ ...p }));
  const halfAngle = count === 2 ? Math.PI / 2 : Math.PI / 2 - Math.PI / count;
  const fortresses = ids.map((id, index) => {
    const anchor = anchors[index]!;
    const direction = Math.atan2(-anchor.y, -anchor.x);
    return {
      id,
      anchor,
      direction,
      halfAngle,
      pieces: healthFormation(anchor, direction, ARENA.legacyFormationPieces, ARENA.pieceRadius),
    };
  });
  return fitDefenceLimits({
    count,
    vertices: arenaVariant(vertices, count, variant),
    ...(variant === "classic" ? {} : { variant }),
    fortresses,
    ...(batProfile === "standard" ? {} : { batProfile }),
    ...(batScale === 1 && batProfile === "standard"
      ? {}
      : { batHalfAngle: profileHalfAngle(batProfile, batScale) }),
  });
}
export const SQUARE_ARENA = createArena();
export const FORTRESSES: readonly Fortress[] = SQUARE_ARENA.fortresses;

export function fortress(id: number, arena: ArenaGeometry = SQUARE_ARENA): Fortress {
  const result = arena.fortresses.find((seat) => seat.id === id);
  if (!result) throw new Error(`Unknown fortress ${id}`);
  return result;
}
export function clampPaddleAngle(
  seat: number,
  angle: number,
  arena: ArenaGeometry = SQUARE_ARENA,
): number {
  const home = fortress(seat, arena);
  const base = home.direction;
  const limit = home.halfAngle - batHalfAngle(arena) / 2;
  return (
    base +
    clamp(
      angleDifference(angle, base),
      home.angleLimits?.[0] ?? -limit,
      home.angleLimits?.[1] ?? limit,
    )
  );
}
export function railPosition(
  seat: number,
  angle: number,
  radius: number = ARENA.railRadius,
  arena: ArenaGeometry = SQUARE_ARENA,
): Vec2 {
  return add(fortress(seat, arena).anchor, scale(unit(angle), radius));
}

/** Bat curvature is independent of the arc along which its midpoint travels. */
export function batCentre(seat: number, angle: number, arena: ArenaGeometry = SQUARE_ARENA): Vec2 {
  return railPosition(seat, angle, ARENA.railRadius - batRadius(arena), arena);
}

export function batRadius(arena: ArenaGeometry = SQUARE_ARENA): number {
  return BAT_PROFILES[arena.batProfile ?? "standard"].radius;
}

/** Physical arc extent shared by collision, rail limits, previews and rendering. */
export function batHalfAngle(arena: ArenaGeometry = SQUARE_ARENA): number {
  return arena.batHalfAngle ?? ARENA.batHalfAngle;
}
