import { BoxGeometry, Group, Mesh, MeshBasicMaterial, TorusGeometry, Vector3 } from "three";
import { ARENA, fortress } from "../simulation/arena";
import { SUPPLIES } from "../simulation/supplies";
import type { GameEvent, MatchState } from "../simulation/types";
import { SEATS } from "./palette";
import { PICKUP_COLOURS } from "./pickup-art";

const SPARK_LIFE = 0.22;
const SPARK_FAN = [-0.6, 0.6, -0.96, 0.96, -0.26, 0.26];
const SPARK_SURFACES = new Set<GameEvent["type"]>([
  "paddle",
  "wall",
  "ball",
  "shield",
  "damage",
  "collection",
  "powerup",
]);

/** Small pooled sparks and fortress rings. No hit-stop or simulation feedback. */
export function createImpactFeedback(root: Group) {
  const chip = new BoxGeometry(0.06, 0.06, 0.22),
    circle = new TorusGeometry(1, 0.025, 5, 48);
  const forward = new Vector3(0, 0, 1);
  const direction = new Vector3();
  const pool = Array.from({ length: 16 }, () => {
    const group = new Group();
    group.name = "impact-feedback";
    group.visible = false;
    root.add(group);
    const material = new MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const ring = new Mesh(circle, material);
    ring.rotation.x = -Math.PI / 2;
    ring.name = "outcome-ring";
    group.add(ring);
    const sparkMaterial = material.clone();
    const sparks = SPARK_FAN.map((angle) => {
      const mesh = new Mesh(chip, sparkMaterial);
      mesh.name = "impact-spark";
      group.add(mesh);
      return { angle, mesh, velocity: new Vector3() };
    });
    return {
      group,
      material,
      ring,
      sparkMaterial,
      sparks,
      origin: new Vector3(),
      age: 10,
      life: SPARK_LIFE,
      outcome: false,
      victory: false,
      hasSparks: false,
    };
  });
  return {
    reset() {
      for (const item of pool) {
        item.age = item.life;
        item.group.visible = false;
      }
    },
    emit(event: GameEvent, reduced: boolean, budget: number, state?: MatchState) {
      const fortressOutcome = event.type === "elimination" || event.type === "victory";
      const outcome = fortressOutcome || event.type === "powerup";
      const hasSparks = !reduced && budget > 0 && SPARK_SURFACES.has(event.type);
      if (!outcome && !hasSparks) return;
      const item =
        pool.find((p) => p.age >= p.life) ?? pool.reduce((a, b) => (a.age > b.age ? a : b));
      item.age = 0;
      item.outcome = outcome;
      item.hasSparks = hasSparks;
      item.victory = event.type === "victory";
      item.life = outcome ? (reduced ? 0.3 : item.victory ? 1.6 : 0.6) : SPARK_LIFE;
      const home =
        fortressOutcome && state && event.seat >= 0 ? fortress(event.seat, state.arena) : null;
      item.group.position.set(
        home ? home.anchor.x + Math.cos(home.direction) * 2.2 : event.position.x,
        0.1,
        home ? home.anchor.y + Math.sin(home.direction) * 2.2 : event.position.y,
      );
      const colour = event.power
        ? PICKUP_COLOURS[event.power]
        : event.type === "collection"
          ? 0xe5ff9b
          : (SEATS[event.seat]?.colour ?? 0x6ce8ff);
      item.material.color.setHex(colour).multiplyScalar(1.6);
      if (!hasSparks) return;
      item.sparkMaterial.color.setHex(colour).multiplyScalar(2.4).addScalar(0.3);
      const normal = event.impact?.normal ?? { x: 1, y: 0 },
        base = Math.atan2(normal.y, normal.x);
      // Physics events report either the struck object's centre or the ball centre.
      let surfaceOffset = 0;
      if (event.impact) {
        if (event.type === "collection" || event.type === "powerup")
          surfaceOffset = SUPPLIES.radius;
        else if (event.type === "damage") surfaceOffset = event.radius ?? ARENA.pieceRadius;
        else if (event.type !== "ball") surfaceOffset = -ARENA.ballRadius * 0.5;
      }
      item.origin.set(normal.x * surfaceOffset, 0.55, normal.y * surfaceOffset);
      item.sparks.forEach((spark, index) => {
        const spread =
          event.type === "ball"
            ? Math.sign(spark.angle) * (Math.PI / 2 + (Math.abs(spark.angle) - 0.6) * 0.55)
            : spark.angle;
        const angle = base + spread;
        const speed = 7.4 - index * 0.48;
        spark.velocity.set(
          Math.cos(angle) * speed,
          1.8 + (index % 3) * 0.6,
          Math.sin(angle) * speed,
        );
        spark.mesh.quaternion.setFromUnitVectors(
          forward,
          direction.copy(spark.velocity).normalize(),
        );
      });
    },
    update(dt: number, reduced: boolean, budget: number) {
      for (const item of pool) {
        item.age += Math.max(0, dt);
        item.group.visible = item.age < item.life;
        if (!item.group.visible) continue;
        const t = item.age / item.life;
        item.material.opacity = (1 - t) * 0.8;
        item.ring.visible = item.outcome;
        item.ring.scale.setScalar(reduced ? 1.3 : 0.8 + t * (item.victory ? 2.2 : 1.3));
        const sparkProgress = Math.min(1, item.age / SPARK_LIFE);
        const fade = 1 - sparkProgress;
        item.sparkMaterial.opacity = Math.min(1, item.age / 0.018) * fade * (0.65 + 0.35 * fade);
        item.sparks.forEach((spark, index) => {
          spark.mesh.visible = item.hasSparks && !reduced && index < budget && sparkProgress < 1;
          if (!spark.mesh.visible) return;
          spark.mesh.position.copy(item.origin).addScaledVector(spark.velocity, item.age);
          spark.mesh.position.y -= 3 * item.age * item.age;
          spark.mesh.scale.set(0.45 + 0.55 * fade, 0.45 + 0.55 * fade, 0.25 + 0.75 * fade);
        });
      }
    },
  };
}
