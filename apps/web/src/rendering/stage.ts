import { createCapsuleReflections } from "./capsule-reflections";
import { createBallReflections } from "./ball-reflections";
import { Group, Mesh } from "three";
import {
  ARENA,
  batHalfAngle,
  batRadius,
  SQUARE_ARENA,
  type ArenaGeometry,
} from "../simulation/arena";
import { createFeatureEdges } from "./feature-edges";

import { arcMesh } from "./arc";
import { createDefenceRail } from "./defence-rail";
import { createArenaBase } from "./base";
import { createHealthFactory } from "./health-piece";
import { SUPPLIES } from "../simulation/supplies";
import { SEATS } from "./palette";

export function createStage(humanSeat = 0, initial: ArenaGeometry = SQUARE_ARENA) {
  const orbs = createBallReflections();
  const root = new Group();
  const base = createArenaBase(humanSeat, initial);
  root.add(base);
  const rails: ReturnType<typeof createDefenceRail>[] = [];
  const paddles: Mesh[] = [];
  const health: Group[][] = [];
  const banks: ReturnType<typeof createCapsuleReflections>[] = [];
  const healthProtection: ((amount: number) => void)[] = [];
  for (const seat of initial.fortresses) {
    const { colour } = SEATS[seat.id]!;
    const rail = createDefenceRail(colour);
    rail.mesh.name = "defence-rail-" + seat.id;
    rails.push(rail);
    root.add(rail.mesh);
    const bank = createCapsuleReflections();
    banks.push(bank);
    const paddle = arcMesh(
      batRadius(initial),
      -batHalfAngle(initial),
      batHalfAngle(initial),
      ARENA.paddleThickness,
      colour,
      0.85,
      1.5,
      orbs,
      bank,
    );

    paddle.name = `paddle-${seat.id}`;
    paddle.userData.batHalfAngle = batHalfAngle(initial);
    paddle.userData.batRadius = batRadius(initial);
    paddle.geometry.translate(ARENA.railRadius - batRadius(initial), 0, 0);
    paddle.add(createFeatureEdges(paddle.geometry, colour, { width: 3.3, power: 1.85 }));
    paddle.position.set(seat.anchor.x, 0.95, seat.anchor.y);
    paddles.push(paddle);
    root.add(paddle);
    const healthPiece = createHealthFactory(colour);
    healthProtection[seat.id] = healthPiece.setProtection;
    health.push(
      Array.from({ length: SUPPLIES.maxPieces }, (_, index) => {
        const position = seat.pieces[index] ?? seat.anchor;
        const piece = healthPiece();
        piece.name = `health-${seat.id}-${index}`;
        piece.position.set(position.x, 0, position.y);
        root.add(piece);
        return piece;
      }),
    );
  }
  return { orbs, banks, root, paddles, health, healthProtection, rails, base };
}
