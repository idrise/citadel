import { DIAL, DIAL_SHADER } from "./dial";
import type { GameEvent } from "../simulation/types";
import { SEATS } from "./palette";
import { Color, Mesh, PlaneGeometry, ShaderMaterial } from "three";

export const GRID_HEIGHT = -3.08;
export const GRID_FADE_START = 38;
export const GRID_FADE_END = 125;
export const GRID_MINOR_SPACING = 2;
export const GRID_MAJOR_SPACING = 10;
export const GRID_DYE_CYCLE_SECONDS = 32;
const FULL_TURN = Math.PI * 2;
const DYE_PALETTE = [0x508cff, 0x42ddee, 0x648cff, 0xa26bff, 0xf06298, 0x886aff];

const GRID_LINE_SHADER = `
  float gridLine(vec2 ground, float spacing) {
    vec2 cell = ground / spacing;
    vec2 footprint = fwidth(cell);
    vec2 distancePixels = abs(fract(cell - 0.5) - 0.5) / max(footprint, vec2(0.0001));
    vec2 densityFade = 1.0 - smoothstep(vec2(0.25), vec2(0.75), footprint);
    vec2 core = 1.0 - smoothstep(vec2(0.45), vec2(1.05), distancePixels);
    vec2 shoulder = 1.0 - smoothstep(vec2(0.8), vec2(3.5), distancePixels);
    vec2 lines = (core + shoulder * 0.12) * densityFade;
    return max(lines.x, lines.y);
  }
`;

/** Fixed world-space lines with dye bands that flow over them. */
export function createWorldGrid() {
  const material = new ShaderMaterial({
    name: "DistantNeonGrid",
    transparent: true,
    depthWrite: false,
    uniforms: {
      minorSpacing: { value: GRID_MINOR_SPACING },
      majorSpacing: { value: GRID_MAJOR_SPACING },
      fadeStart: { value: GRID_FADE_START },
      fadeEnd: { value: GRID_FADE_END },
      dyePalette: { value: DYE_PALETTE.map((colour) => new Color(colour)) },
      dyePhase: { value: 0 },
      groundColour: { value: new Color(0x030710) },
      hazeColour: { value: new Color(0x080f1c) },
      dialRadius: { value: 14 },
      returnPhase: { value: 1 },
      returnAngle: { value: 0 },
      returnColour: { value: new Color() },
      musicGain: { value: 1 },
      musicWave: { value: -1 },
    },
    vertexShader: `
      varying vec2 groundPosition;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        groundPosition = world.xz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform float minorSpacing;
      uniform float majorSpacing;
      uniform float fadeStart;
      uniform float fadeEnd;
      uniform vec3 dyePalette[${DYE_PALETTE.length}];
      uniform float dyePhase;
      uniform vec3 groundColour;
      uniform vec3 hazeColour;
      uniform float dialRadius;
      uniform float returnPhase;
      uniform float returnAngle;
      uniform vec3 returnColour;
      uniform float musicGain;
      uniform float musicWave;
      varying vec2 groundPosition;

      ${GRID_LINE_SHADER}
      ${DIAL_SHADER}

      vec3 tieDye(vec2 floorPoint) {
        vec2 p = floorPoint * 0.12;
        // Two offset folds move the colour boundaries independently of the grid lines.
        vec2 folded = p + 0.8 * vec2(
          sin(p.y * 1.19 + 0.65 * sin(p.x + dyePhase)),
          sin(p.x * 0.91 - 0.65 * cos(p.y - dyePhase))
        );
        float bands = 0.29 * sin(folded.x * 1.12 + folded.y * 0.61 +
          1.35 * sin(folded.y * 1.14 - dyePhase));
        float washes = 0.22 * sin(folded.y * 0.93 - folded.x * 0.77 + dyePhase);
        float tone = 0.15 * folded.x - 0.13 * folded.y + bands + washes + dyePhase / ${FULL_TURN};
        float stop = fract(tone) * ${DYE_PALETTE.length}.0;
        int from = int(stop);
        int to = (from + 1) % ${DYE_PALETTE.length};
        return mix(dyePalette[from], dyePalette[to], smoothstep(0.0, 1.0, fract(stop)));
      }

      void main() {
        float distanceFromArena = length(groundPosition);
        float haze = smoothstep(fadeStart, fadeEnd, distanceFromArena);
        // Calibrated rings stay anchored to the floor during camera moves.
        float r = distanceFromArena;
        float pixel = max(fwidth(r), 0.001);
        float angle = atan(groundPosition.y, groundPosition.x) / ${FULL_TURN};
        float rim = abs(r - dialRadius);
        vec2 along = vec2(-groundPosition.y, groundPosition.x) / max(r, 0.001);
        float tangent = max(0.001, abs(dot(dFdx(groundPosition), along)) + abs(dot(dFdy(groundPosition), along)));
        float lines = 0.036 * gridLine(groundPosition, minorSpacing)
                    + 0.076 * gridLine(groundPosition, majorSpacing);
        vec3 colour = mix(groundColour, hazeColour, haze);
        float waveRadius = 12.0 + max(musicWave, 0.0) * 26.0;
        float delta = (r - waveRadius) / 1.8;
        float wave = musicWave < 0.0 ? 0.0 : exp(-delta * delta) * (1.0 - musicWave);
        vec3 dye = tieDye(groundPosition);
        float halo = 1.0 / (1.0 + 0.24 * rim * rim);
        float glow = lines * (musicGain + wave * 3.0);
        colour += dye * (glow + halo * 0.026 + wave * 0.05) * (1.0 - haze);
        vec3 sweep = vec3(0.0);
        if (returnPhase < 1.0 && rim < 2.0) {
          float travel = abs(fract(angle - returnAngle + 0.5) - 0.5);
          float front = 1.0 - smoothstep(0.015, 0.115, abs(travel - returnPhase * 0.48));
          float envelope = smoothstep(0.0, 0.09, returnPhase) * (1.0 - smoothstep(0.55, 1.0, returnPhase));
          sweep = returnColour * front * envelope;
        }
        float offset = r - dialRadius;
        if (offset > -0.8 && offset < ${DIAL.width} + 0.8)
          colour += dialLight(offset, angle, dialRadius, pixel, tangent, dye, mix(1.0, musicGain, 0.36) + wave * 0.45, sweep);
        float deck = 1.0 - smoothstep(${DIAL.width} + 0.3, ${DIAL.width} + 0.85, offset);
        gl_FragColor = vec4(colour, mix(0.09,1.0,deck));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const grid = new Mesh(new PlaneGeometry(600, 600), material);
  grid.renderOrder = -5;
  grid.name = "world-grid";
  grid.rotation.x = -Math.PI / 2;
  grid.position.y = GRID_HEIGHT;
  return grid;
}

/** Advance only with visible animation time, so resuming continues the same dye pattern. */
export function advanceGridDye(
  grid: ReturnType<typeof createWorldGrid>,
  dt: number,
  frozen: boolean,
) {
  if (frozen || !Number.isFinite(dt) || dt <= 0) return;
  const phase = grid.material.uniforms.dyePhase!;
  phase.value = (phase.value + (dt / GRID_DYE_CYCLE_SECONDS) * FULL_TURN) % FULL_TURN;
}

/** A local return lights both sides of the dial. Let each sweep finish even in dense rallies. */
export function createReturnSweep(grid: ReturnType<typeof createWorldGrid>) {
  const { returnPhase: phase, returnAngle: angle, returnColour: colour } = grid.material.uniforms;
  return {
    hit(event: Pick<GameEvent, "type" | "seat" | "position">, seat: number) {
      if (event.type !== "paddle" || event.seat !== seat || phase!.value < 1) return;
      angle!.value = Math.atan2(event.position.y, event.position.x) / FULL_TURN;
      colour!.value.setHex(SEATS[seat]!.colour);
      phase!.value = 0;
    },
    advance(dt: number, paused: boolean, reduced: boolean) {
      if (reduced) phase!.value = 1;
      else if (!paused && Number.isFinite(dt) && dt > 0)
        phase!.value = Math.min(1, phase!.value + dt / 0.64);
    },
    reset() {
      phase!.value = 1;
    },
  };
}

/** Follow the interpolated outline, leaving room for the illuminated corner posts. */
export function dialRadius(vertices: readonly { x: number; y: number }[]) {
  let outer = 0;
  for (const p of vertices) outer = Math.max(outer, Math.hypot(p.x, p.y));
  return outer + 1.6;
}
