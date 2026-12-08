import { Color, Mesh, PlaneGeometry, ShaderMaterial } from "three";

export const GRID_HEIGHT = -3.08;
export const GRID_FADE_START = 38;
export const GRID_FADE_END = 125;
export const GRID_MINOR_SPACING = 2;
export const GRID_MAJOR_SPACING = 10;
export const GRID_DYE_CYCLE_SECONDS = 32;
const FULL_TURN = Math.PI * 2;
const DYE_PALETTE = [0xf48683, 0xeeb86d, 0xaed77e, 0x63c7b6, 0xb18bed, 0xf184bc];

/** The ground and the gravity well read the same lines in absolute floor coordinates. */
export const GRID_LINE_SHADER = `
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
    uniforms: {
      minorSpacing: { value: GRID_MINOR_SPACING },
      majorSpacing: { value: GRID_MAJOR_SPACING },
      fadeStart: { value: GRID_FADE_START },
      fadeEnd: { value: GRID_FADE_END },
      dyePalette: { value: DYE_PALETTE.map((colour) => new Color(colour)) },
      dyePhase: { value: 0 },
      groundColour: { value: new Color(0x030710) },
      hazeColour: { value: new Color(0x080f1c) },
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
      uniform float musicGain;
      uniform float musicWave;
      varying vec2 groundPosition;

      ${GRID_LINE_SHADER}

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
        float nearArena = smoothstep(9.5, 16.0, max(abs(groundPosition.x), abs(groundPosition.y)));
        float lines = 0.23 * gridLine(groundPosition, minorSpacing) + 0.58 * gridLine(groundPosition, majorSpacing);
        vec3 colour = mix(groundColour, hazeColour, haze);
        float waveRadius = 12.0 + max(musicWave, 0.0) * 26.0;
        float wave = musicWave < 0.0 ? 0.0 : exp(-pow((distanceFromArena - waveRadius) / 1.8, 2.0)) * (1.0 - musicWave);
        if (lines > 0.0 || wave > 0.001) {
          vec3 dye = tieDye(groundPosition);
          float glow = lines * mix(0.45, 1.0, nearArena) * (musicGain + wave * 2.2);
          colour += dye * (glow + wave * 0.055) * (1.0 - haze);
        }
        gl_FragColor = vec4(colour, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const grid = new Mesh(new PlaneGeometry(600, 600), material);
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
