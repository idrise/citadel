import {
  Color,
  DoubleSide,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Sphere,
  Vector3,
} from "three";
import { fortress, type ArenaGeometry, type Fortress } from "../simulation/arena";
import { defenceArcLimits } from "../simulation/defence-arc";
import { MAX_PLAYERS } from "../simulation/player-count";
import { pickupShieldActive, SHIELD_RADIUS } from "../simulation/pickup-shield";
import type { MatchState } from "../simulation/types";
import { SEATS } from "./palette";

const SHIELD_FADE_SECONDS = 0.24;

export function createPickupShieldView(root: Group) {
  const shields = Array.from({ length: MAX_PLAYERS }, (_, seat) => {
    const geometry = new PlaneGeometry(1, 1, 64, 1);
    geometry.boundingSphere = new Sphere(new Vector3(), Math.hypot(SHIELD_RADIUS, 1.24));
    const material = new ShaderMaterial({
      uniforms: {
        colour: { value: new Color(0xa6f1ff).lerp(new Color(SEATS[seat]!.colour), 0.28) },
        time: { value: 0 },
        opacity: { value: 0 },
      },
      vertexShader: `
        varying vec2 surface;
        void main() {
          surface = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 colour;
        uniform float time;
        uniform float opacity;
        varying vec2 surface;
        float trace(float y, float centre, float width) {
          return 1.0 - smoothstep(width, width + max(fwidth(y - centre), 0.015), abs(y - centre));
        }
        void main() {
          float x = surface.x;
          float y = surface.y;
          float stepX = x * 49.0 + time * 5.0;
          float zigzag = abs(fract(stepX) * 2.0 - 1.0) - 0.5;
          float filament = 0.51 + sin(x * 72.0 - time * 12.0) * 0.095 + zigzag * 0.27;
          float branch = 0.52 + sin(x * 49.0 + time * 9.0) * 0.18 - zigzag * 0.18;
          float spark = max(trace(y, filament, 0.019), trace(y, branch, 0.012) * 0.61);
          float rail = max(trace(y, 0.065, 0.012), trace(y, 0.91, 0.013));
          float coverage = 0.15 * sin(y * 3.14159) + 0.72 * spark + 0.45 * rail;
          gl_FragColor = vec4(colour * (0.82 + spark * 1.3), opacity * coverage);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: DoubleSide,
    });
    const mesh = new Mesh(geometry, material);
    mesh.name = `pickup-shield-arc-${seat}`;
    mesh.visible = false;
    root.add(mesh);
    return {
      mesh,
      arena: undefined as ArenaGeometry | undefined,
      home: undefined as Fortress | undefined,
      limits: null as ReturnType<typeof defenceArcLimits>,
    };
  });
  return {
    update(state: MatchState, dt: number, reduced: boolean) {
      shields.forEach((shield, seat) => {
        const { mesh } = shield;
        const player = state.players[seat];
        const active =
          state.phase === "playing" && !!player && pickupShieldActive(player, state.elapsed);
        const opacity = mesh.material.uniforms.opacity!;
        opacity.value = active
          ? 1
          : Math.max(0, opacity.value - Math.max(0, dt) / SHIELD_FADE_SECONDS);
        mesh.visible = opacity.value > 0 && shield.limits !== null;
        if (!active) return;
        const home = fortress(seat, state.arena);
        mesh.position.set(home.anchor.x, 0, home.anchor.y);
        mesh.rotation.y = -home.direction;
        if (shield.arena !== state.arena || shield.home !== home) {
          shield.arena = state.arena;
          shield.home = home;
          shield.limits = defenceArcLimits(state.arena, home, SHIELD_RADIUS);
          mesh.visible = shield.limits !== null;
          if (!shield.limits) return;
          const [start, end] = shield.limits;
          const uv = mesh.geometry.getAttribute("uv");
          const positions = mesh.geometry.getAttribute("position");
          for (let i = 0; i < uv.count; i++) {
            const angle = start + uv.getX(i) * (end - start);
            positions.setXYZ(
              i,
              Math.cos(angle) * SHIELD_RADIUS,
              0.06 + uv.getY(i) * 1.18,
              Math.sin(angle) * SHIELD_RADIUS,
            );
          }
          positions.needsUpdate = true;
        }
        mesh.material.uniforms.time!.value = reduced ? 0 : state.elapsed;
      });
    },
  };
}
