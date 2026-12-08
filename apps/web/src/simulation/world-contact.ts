import { ARENA } from "./arena";
import { sweepCircle, sweepPaddle, sweepWalls, type Contact } from "./collision";
import { sweepPickupShield } from "./pickup-shield";
import { SUPPLIES } from "./supplies";
import { alive, type BallState, type MatchState } from "./types";
import { add, scale, sub, type Vec2 } from "./vector";

export interface Impact extends Contact {
  type: "paddle" | "shield" | "piece" | "wall" | "pickup";
  seat: number;
  piece: number;
  offset: number;
}
export interface BallImpact extends Impact {
  position: Vec2;
}

export const worldContactRank = { paddle: 0, shield: 1, piece: 2, wall: 3, pickup: 4 };
/** First world contact at the shared tick time; no mutation, RNG, damage or serves. */
export function findBallImpact(
  state: MatchState,
  flight: {
    ball: BallState;
    struckPaddles: ReadonlySet<number>;
    passedSupplies: ReadonlySet<number>;
  },
  velocity: Vec2,
  previousAngles: number[],
  dt: number,
  elapsed: number,
  remaining: number,
  previousPieces: Vec2[][],
  at = state.elapsed - dt + elapsed,
): Impact | undefined {
  const { ball, struckPaddles, passedSupplies } = flight;
  const contacts: Impact[] = sweepWalls(ball.position, velocity, remaining, state.arena).map(
    (contact) => ({
      ...contact,
      type: "wall",
      seat: -1,
      piece: -1,
      offset: 0,
    }),
  );
  for (const player of state.players) {
    if (!alive(player)) continue;
    const before = previousAngles[player.id] ?? player.angle;
    const angularVelocity = (player.angle - before) / dt;
    const paddle = struckPaddles.has(player.id)
      ? null
      : sweepPaddle(
          ball.position,
          velocity,
          player.id,
          before + angularVelocity * elapsed,
          angularVelocity,
          remaining,
          state.arena,
        );
    if (paddle) contacts.push({ ...paddle, type: "paddle", seat: player.id, piece: -1 });
    const shield = sweepPickupShield(ball.position, velocity, player, remaining, state.arena, at);
    if (shield) contacts.push({ ...shield, type: "shield", seat: player.id, piece: -1, offset: 0 });
    player.pieces.forEach((body, piece) => {
      if (!player.health[piece]) return;
      const beforePiece = previousPieces[player.id]?.[piece] ?? body.position;
      const pieceVelocity = scale(sub(body.position, beforePiece), 1 / dt);
      const centre = add(beforePiece, scale(pieceVelocity, elapsed));
      const contact = sweepCircle(
        ball.position,
        sub(velocity, pieceVelocity),
        centre,
        body.radius + ARENA.ballRadius,
        remaining,
      );
      if (contact) contacts.push({ ...contact, type: "piece", seat: player.id, piece, offset: 0 });
    });
  }
  for (const drop of state.supplies) {
    if (drop.age < SUPPLIES.fall || passedSupplies.has(drop.id)) continue;
    const contact = sweepCircle(
      ball.position,
      velocity,
      drop.position,
      SUPPLIES.radius + ARENA.ballRadius,
      remaining,
    );
    if (contact)
      contacts.push({
        ...contact,
        type: "pickup",
        seat: ball.striker ?? ball.seat,
        piece: drop.id,
        offset: 0,
      });
  }
  contacts.sort(
    (a, b) =>
      a.time - b.time ||
      worldContactRank[a.type] - worldContactRank[b.type] ||
      a.seat - b.seat ||
      a.piece - b.piece,
  );
  return contacts[0];
}
