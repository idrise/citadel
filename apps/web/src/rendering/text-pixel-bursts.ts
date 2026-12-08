import {
  Color,
  Float32BufferAttribute,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Light,
  MathUtils,
  Mesh,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import { renderNeonTextSprite } from "./neon-text-sprite";
import { textPixelFragmentShader, textPixelVertexShader } from "./text-pixel-shader";
import { GO_DURATION } from "../session/level-start-cue";

const FADE_IN_DURATION = 0.17;
const PIXEL_TRANSITION_START = 0.15;
const PIXEL_TRANSITION_END = 0.28;
const START_MAGNIFICATION = 0.86;
const POOL_SIZE = 6;

interface BurstAppearance {
  opacity?: number;
  /** A live world anchor with camera-facing radii in world units. */
  clearance?: { centre: Vector3; radii: Vector2 };
}
export const VICTORY_TEXT_DURATION = 1.85;
const VICTORY_TEXT_BURST = 0.58;
const MOTION = {
  rush: { duration: 1.8, fadeOut: 1.52, magnification: 49 },
  award: { duration: 1.12, fadeOut: 0.89, magnification: 14 },
  compact: { duration: 1.28, fadeOut: 0.9, magnification: 4.5 },
  countdown: { duration: 1, fadeOut: 0.65, magnification: 3.8 },
  go: { duration: GO_DURATION, fadeOut: 0.89, magnification: 34 },
  victory: { duration: VICTORY_TEXT_DURATION, fadeOut: 1.29, magnification: 1.2 },
  stationary: { duration: 1.5, fadeOut: 1.5, magnification: 1 },
} as const;
type BurstMotion = keyof typeof MOTION;

export function createTextPixelGeometry(width: number, height: number) {
  const texels = new Float32Array(width * height * 2);
  for (let i = 0; i < width * height; i++) {
    texels[i * 2] = i % width;
    texels[i * 2 + 1] = Math.floor(i / width);
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute("texel", new InstancedBufferAttribute(texels, 2));
  geometry.instanceCount = width * height;
  return geometry;
}

function pixelMaterial() {
  return new ShaderMaterial({
    name: "NeonTextPixels",
    uniforms: {
      sprite: { value: null },
      grid: { value: new Vector2() },
      viewport: { value: new Vector4(0, 0, 1, 1) },
      pixelDensity: { value: 1 },
      tint: { value: new Color() },
      magnification: { value: START_MAGNIFICATION },
      pixelMix: { value: 0 },
      brightnessGain: { value: 1 },
      opacity: { value: 0 },
      clearance: { value: new Vector4(0, 0, 0, 0) },
      sheen: { value: -0.22 },
      firework: { value: 0 },
    },
    vertexShader: textPixelVertexShader,
    fragmentShader: textPixelFragmentShader,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
}

interface TextSprite {
  target: WebGLRenderTarget;
  geometry: InstancedBufferGeometry;
}
type BurstMesh = Mesh<InstancedBufferGeometry, ShaderMaterial>;
type PooledBurst = {
  mesh: BurstMesh;
  age: number;
  motion: BurstMotion;
  appearance: BurstAppearance | undefined;
};

function useSprite(mesh: BurstMesh, sprite: TextSprite) {
  mesh.geometry = sprite.geometry;
  mesh.material.uniforms.sprite!.value = sprite.target.texture;
  mesh.material.uniforms.grid!.value.set(sprite.target.width, sprite.target.height);
}

function sampleBurst(mesh: BurstMesh, motion: BurstMotion, age: number, still = false, gain = 1) {
  const { duration, fadeOut, magnification } = MOTION[motion];
  const stationary = still || motion === "stationary";
  const attack = motion === "go" ? 1 : MathUtils.smoothstep(age, 0, FADE_IN_DURATION);
  const fireworks = motion === "victory";
  const scatter = fireworks && !stationary ? Math.max(0, age - VICTORY_TEXT_BURST) : 0;
  const uniforms = mesh.material.uniforms;
  mesh.visible = age < duration;
  uniforms.magnification!.value = stationary
    ? 1
    : MathUtils.lerp(START_MAGNIFICATION, magnification, (age / duration) ** 3.5);
  uniforms.pixelMix!.value = stationary
    ? 0
    : fireworks
      ? MathUtils.smoothstep(scatter, 0, 0.16)
      : MathUtils.smoothstep(age, PIXEL_TRANSITION_START, PIXEL_TRANSITION_END);
  uniforms.firework!.value = scatter;
  uniforms.brightnessGain!.value = 1;
  uniforms.opacity!.value =
    gain * (stationary ? 1 : attack * (1 - MathUtils.smoothstep(age, fadeOut, duration)));
  uniforms.sheen!.value = stationary ? -0.22 : MathUtils.lerp(-0.22, 1.22, Math.min(1, age / 0.74));
}

type TimedBurst<Text> = {
  text: Text;
  position: Vector3;
  colour: number;
  motion: BurstMotion;
  age: number;
  still: boolean;
};

type HeldText<Text> = {
  text: Text;
  position: Vector3;
  colour: number;
  opacity: number;
  pixelMix: number;
  brightnessGain: number;
};

/** Draw before attaching the canvas to upload every sprite's geometry and link both shader variants. */
function warmBursts(
  renderer: WebGLRenderer,
  scene: Scene,
  meshes: BurstMesh[],
  sprites: Iterable<TextSprite>,
) {
  const warmScene = new Scene();
  warmScene.add(...meshes);
  // Three.js includes the scene's light counts in ShaderMaterial program keys.
  scene.traverseVisible((object) => {
    if (object instanceof Light) warmScene.add(object.clone(false));
  });
  const camera = new PerspectiveCamera(45, 1, 0.1, 10);
  camera.position.z = 3;
  const buffer = new WebGLRenderTarget(8, 8, { type: HalfFloatType });
  const previous = renderer.getRenderTarget();
  const face = renderer.getActiveCubeFace();
  const mip = renderer.getActiveMipmapLevel();
  try {
    renderer.setRenderTarget(buffer);
    for (const sprite of sprites) {
      useSprite(meshes[0]!, sprite);
      renderer.render(warmScene, camera);
    }
    renderer.setRenderTarget(null);
    renderer.render(warmScene, camera);
  } finally {
    renderer.setRenderTarget(previous, face, mip);
    buffer.dispose();
    for (const object of warmScene.children) if (object instanceof Light) object.dispose();
    warmScene.clear();
  }
}

/** Preload the registered text at viewport startup. Playing a burst only reuses cached resources. */
export function createTextPixelBursts<Text extends string>(
  renderer: WebGLRenderer,
  scene: Scene,
  texts: readonly [Text, ...Text[]],
  poolSize = POOL_SIZE,
) {
  const sprites = new Map<Text, TextSprite>();
  const meshes: BurstMesh[] = [];
  const pool: PooledBurst[] = [];
  function dispose() {
    for (const mesh of meshes) {
      scene.remove(mesh);
      mesh.material.dispose();
    }
    for (const { target, geometry } of sprites.values()) {
      target.dispose();
      geometry.dispose();
    }
    meshes.length = 0;
    sprites.clear();
  }

  try {
    for (const text of new Set(texts)) {
      const target = renderNeonTextSprite(renderer, text);
      sprites.set(text, { target, geometry: createTextPixelGeometry(target.width, target.height) });
    }
    const first = sprites.get(texts[0])!;
    const displaySize = new Vector2();
    const viewPoint = new Vector3();
    for (let index = 0; index <= poolSize; index++) {
      const material = pixelMaterial();
      const mesh = new Mesh(first.geometry, material);
      const burst: PooledBurst = { mesh, age: 0, motion: "rush", appearance: undefined };
      if (index < poolSize) pool.push(burst);
      mesh.name = "neon-text-pixels";
      mesh.frustumCulled = false;
      mesh.onBeforeRender = (renderer, _scene, camera) => {
        const viewport = renderer.getCurrentViewport(material.uniforms.viewport!.value as Vector4);
        material.uniforms.pixelDensity!.value =
          viewport.w / Math.max(1, renderer.getSize(displaySize).y);
        const zone = material.uniforms.clearance!.value as Vector4;
        zone.set(0, 0, 0, 0);
        const clearance = burst.appearance?.clearance;
        if (clearance && clearance.radii.x > 0 && clearance.radii.y > 0) {
          viewPoint.copy(clearance.centre).applyMatrix4(camera.matrixWorldInverse);
          const depth = -viewPoint.z;
          if (depth > 0) {
            const projection = camera.projectionMatrix;
            viewPoint.applyMatrix4(projection);
            zone.set(
              viewport.x + (viewPoint.x * 0.5 + 0.5) * viewport.z,
              viewport.y + (viewPoint.y * 0.5 + 0.5) * viewport.w,
              (projection.elements[0]! * viewport.z * clearance.radii.x) / (2 * depth),
              (projection.elements[5]! * viewport.w * clearance.radii.y) / (2 * depth),
            );
          }
        }
        material.uniformsNeedUpdate = true;
      };
      useSprite(mesh, first);
      meshes.push(mesh);
    }
    warmBursts(renderer, scene, meshes, sprites.values());
    for (const mesh of meshes) {
      mesh.visible = false;
      scene.add(mesh);
    }
  } catch (error) {
    dispose();
    throw error;
  }

  const timed = meshes[poolSize]!;
  function setTimed(cue: Pick<TimedBurst<Text>, "text" | "position" | "colour">) {
    const sprite = sprites.get(cue.text)!;
    if (timed.geometry !== sprite.geometry) useSprite(timed, sprite);
    timed.position.copy(cue.position);
    timed.material.uniforms.tint!.value.setHex(cue.colour);
  }
  return {
    spriteWidth(text: Text) {
      return sprites.get(text)!.target.width;
    },
    showHeld(cue: HeldText<Text> | null) {
      timed.visible = Boolean(cue && cue.opacity > 0);
      if (!cue) return;
      setTimed(cue);
      const uniforms = timed.material.uniforms;
      uniforms.magnification!.value = 1;
      uniforms.pixelMix!.value = cue.pixelMix;
      uniforms.brightnessGain!.value = cue.brightnessGain;
      uniforms.sheen!.value = -0.22;
      uniforms.opacity!.value = cue.opacity;
      uniforms.firework!.value = 0;
    },
    showTimed(cue: TimedBurst<Text> | null) {
      if (!cue) {
        timed.visible = false;
        return;
      }
      setTimed(cue);
      sampleBurst(timed, cue.motion, cue.age, cue.still);
    },
    emit(
      text: Text,
      position: Vector3,
      colour: number,
      motion: BurstMotion = "rush",
      appearance?: BurstAppearance,
    ) {
      const sprite = sprites.get(text)!;
      const burst =
        pool.find(({ mesh }) => !mesh.visible) ?? pool.reduce((a, b) => (a.age >= b.age ? a : b));
      const { mesh } = burst;
      burst.age = 0;
      burst.motion = motion;
      burst.appearance = appearance;
      useSprite(mesh, sprite);
      mesh.position.copy(position);
      mesh.material.uniforms.tint!.value.setHex(colour);
      sampleBurst(mesh, motion, 0, false, appearance?.opacity);
    },
    update(this: void, dt: number, reduced: boolean) {
      for (const burst of pool) {
        const { mesh } = burst;
        if (!mesh.visible) continue;
        burst.age += Math.max(0, dt);
        if (reduced && burst.motion !== "stationary") mesh.visible = false;
        else sampleBurst(mesh, burst.motion, burst.age, false, burst.appearance?.opacity);
      }
    },
    reset(this: void) {
      for (const mesh of meshes) mesh.visible = false;
    },
    dispose,
  };
}
