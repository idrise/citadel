import type { ServePlan } from "./bot-serve";
import type { RoundDifficulty } from "./difficulty";
import type { OutlineTransition } from "./outline-transition";
import type { ArenaGeometry } from "./arena";
import type { Vec2 } from "./vector";
import type { BatSwipe } from "./flight";

export interface PlayerIntent {
  version: 1;
  targetAngle: number | null;
  steer: number;
  launch: boolean;
}
export const IDLE_INTENT: PlayerIntent = { version: 1, targetAngle: null, steer: 0, launch: false };
export interface PieceBody {
  position: Vec2;
  velocity: Vec2;
  radius: number;
}
export interface PlayerState {
  id: number;
  angle: number;
  health: boolean[];
  pieces: PieceBody[];
  swipe?: BatSwipe;
  collectedFormation?: boolean;
  /** Playing-time deadline after a loss; Infinity is reserved for the isolated title demo. */
  protectedUntil?: number;
  pickupShieldUntil?: number;
}
export interface BotState {
  targetAngle: number;
  reactionAt: number;
  serveDelay: number;
  serveTarget: Vec2 | null;
  serveError?: number;
  servePlan?: ServePlan;
  idleAt?: number;
  stroke?: {
    ballId: number;
    angle: number;
    contactAngle: number;
    swipe: number;
    contactAt: number;
    plannedAt: number;
  };
}
export type PowerPickup = "multiball" | "shield" | "gravity-warp";
export interface SupplyDrop {
  id: number;
  position: Vec2;
  age: number;
  kind?: PowerPickup;
}
export interface GravityWell {
  position: Vec2;
  velocity: Vec2;
  radius: number;
  updatedAt: number;
  until: number;
}
export interface PickupState {
  nextDrop?: number;
  /** Playing-time deadline for the next power drop. */
  nextDropAt?: number;
  multiball?: { position: Vec2; seat: number; until: number };
  gravity?: GravityWell;
}
export interface BallState {
  temporary?: true;
  /** Wall contacts since the last bat return or serve; missing in older snapshots. */
  wallBounces?: number;
  /** Active-flight seconds since this ball last scored; absent in legacy fixed-speed replays. */
  rallyTime?: number;
  striker?: number;
  id: number;
  phase: "ready" | "active";
  seat: number;
  age: number;
  position: Vec2;
  velocity: Vec2;
  slowSeat: number | null;
  spin?: number;
}
export interface ImpactDetails {
  time: number;
  normal: Vec2;
  incoming: Vec2;
  outgoing: Vec2;
  spin: number;
}
export interface GameEvent {
  id: number;
  tick: number;
  type:
    | "arrival"
    | "launch"
    | "paddle"
    | "wall"
    | "ball"
    | "shield"
    | "damage"
    | "elimination"
    | "victory"
    | "supply"
    | "powerup"
    | "collection";
  position: Vec2;
  seat: number;
  piece: number | null;
  ballId?: number;
  otherBallId?: number;
  power?: PowerPickup;
  /** Capsule the incoming shot would have destroyed if the local bat had stayed put. */
  savedPiece?: number;
  /** A prolonged wall rally was redirected through a live guard lane. */
  recovered?: true;
  /** Optional read-only observer credit; never determines damage or revenge serves. */
  attackerSeat?: number | null;
  radius?: number;
  returnTo?: Vec2;
  impact?: ImpactDetails;
}
export type BotDifficulty = "beginner" | "standard" | "expert";
export interface MatchOptions {
  /** Enabled by graded rounds; optional for legacy fixed-speed physics replays. */
  rallyAcceleration?: boolean;
  /** Replay compatibility; current pointer response defaults to arena tuning. */
  pointerPaddleSpeed?: number;
  botDifficulty?: BotDifficulty;
  botLevel?: number;
  humanSeat: number;
  slowdown: boolean;
  serveTimeout: number;
  ballSpeed: number;
  ballInterval: number;
  maxBalls: number;
}
export interface ArenaMorph {
  postSource?: { vertices: readonly Vec2[]; lift: number };
  outline: OutlineTransition;
  from: ArenaGeometry;
  to: ArenaGeometry;
  elapsed: number;
  duration: number;
}
export interface MatchState {
  difficulty?: RoundDifficulty;
  arena: ArenaGeometry;
  morph: ArenaMorph | null;
  eliminations: { seat: number; elapsed: number }[];
  tick: number;
  elapsed: number;
  countdown: number;
  phase: "countdown" | "playing" | "finished";
  players: PlayerState[];
  bots: BotState[];
  balls: BallState[];
  supplies: SupplyDrop[];
  pickups?: PickupState;
  nextSupplyId: number;
  supplySeed: number;
  supplyRng: number;
  lastSupplyPosition: Vec2 | null;
  nextBallId: number;
  rng: number;
  winner: number | null;
  events: GameEvent[];
  nextEventId: number;
  stats: { paddleHits: number; damage: number; collisionCaps: number };
}
export const DEFAULT_OPTIONS: MatchOptions = {
  humanSeat: 0,
  slowdown: false,
  serveTimeout: 1.8,
  ballSpeed: 24,
  ballInterval: 15,
  maxBalls: 4,
};
export const alive = (player: PlayerState): boolean => player.health.some(Boolean);
