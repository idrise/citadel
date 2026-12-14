import { createSkyline } from "./skyline";
import { createAdaptiveResolution } from "./adaptive-resolution";
import { createGpuTimer } from "./gpu-timer";
import { MAX_PLAYERS } from "../simulation/player-count";
import { seatLights } from "./seat-lights";
import { createSettingsControls } from "../input/settings-controls";
import type { SettingKey, SettingsAction } from "./scene-settings";
import { creditedPlayerKill } from "./elimination-burst";
import { createTitleTransition, type TitleFrame } from "./title-transition";
import {
  ACESFilmicToneMapping,
  Box3,
  Color,
  MathUtils,
  PointLight,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { createArena, fortress, SQUARE_ARENA, type ArenaGeometry } from "../simulation/arena";
import type { MatchState } from "../simulation/types";
import { disposeScene } from "./dispose-scene";
import { createArenaView, type ViewOptions } from "./arena-view";
import {
  createArenaCamera,
  fitArenaCamera,
  FOREGROUND_PADDING,
  screenToArena,
  type HorizontalCameraFit,
} from "./camera";
import { updateGameplayFraming } from "./gameplay-framing";
import { cameraDanger, createCameraMotion } from "./camera-motion";
import { createBloom } from "./bloom";
import { createNeonEnvironment } from "./neon-environment";
import { lightArena } from "./lighting";
import { advanceGridDye, createReturnSweep, createWorldGrid, dialRadius } from "./world-grid";
import { effectsProfile } from "./quality";
import { musicLight } from "./music-light";
import type { SceneAction } from "./scene-menu";
import { createMenuOverlay } from "./menu-overlay";
import { createSceneControls } from "../input/scene-controls";
import { createVictoryFireworks } from "./victory-fireworks";
import { createRewardFeedback } from "./reward-feedback";
import { createResultText } from "./result-text";
import { createTexturedLettering } from "./textured-lettering";
import { SEATS } from "./palette";

/** Explicit benchmark overrides; never read from or written to player preferences. */
export interface DiagnosticRendering {
  fixedScale: number;
  bloom: boolean;
  floorReflection: boolean;
  wallReflections: boolean;
}

/** Owns camera, projection and graphics resources. Gameplay stays in the simulation. */
export function createViewport(
  container: HTMLElement,
  humanSeat = 0,
  initial: ArenaGeometry = SQUARE_ARENA,
  onSceneAction: (action: SceneAction) => void = () => {},
  settingsCallbacks?: {
    action: (action: SettingsAction) => void;
    change: (key: SettingKey, value: number) => void;
  },
  diagnostic?: DiagnosticRendering,
) {
  const coarsePointer = matchMedia("(pointer: coarse)");
  const mobile = navigator.maxTouchPoints > 0 || coarsePointer.matches;
  const renderer = new WebGLRenderer({ antialias: !mobile, powerPreference: "high-performance" });
  renderer.localClippingEnabled = true;
  renderer.info.autoReset = false;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = false;
  const resolution = createAdaptiveResolution();
  const gpu = createGpuTimer(renderer.getContext() as WebGL2RenderingContext);
  let renderCpuMs = 0;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", "Citadel arena");
  canvas.setAttribute("aria-describedby", "game-controls");
  canvas.setAttribute("role", "application");
  const scene = new Scene();
  scene.background = new Color(0x080f1c);
  const createLabel = createTexturedLettering(renderer);
  const arena = createArenaView(humanSeat, initial, mobile, createLabel);
  const worldGrid = createWorldGrid();
  const sweep = createReturnSweep(worldGrid);
  const skyline = createSkyline();
  scene.add(arena.root, worldGrid, skyline.mesh);
  const menu = createMenuOverlay(createLabel);
  const fireworks = createVictoryFireworks(scene);
  const controls = createSceneControls(container, onSceneAction, (action) => menu.hover(action));
  const settingsControls = createSettingsControls(
    container,
    (action) => settingsCallbacks?.action(action),
    (key, value) => settingsCallbacks?.change(key, value),
  );
  const disposeLighting = lightArena(scene, createArena(MAX_PLAYERS));
  const rewards = createRewardFeedback(renderer, scene);
  const resultText = createResultText(renderer, menu.scene, menu.camera);
  const disposeEnvironment = createNeonEnvironment(renderer, scene, initial);
  const environmentTexture = scene.environment;
  let profile = effectsProfile();
  const camera = createArenaCamera(humanSeat, initial);
  camera.layers.enable(1);
  const motion = createCameraMotion(camera);
  const title = createTitleTransition();
  let lastPresentation: TitleFrame | undefined;
  let titleMoving = false;
  let lastFeedbackEvent = -1;
  let aspect = 1;
  const bounds = new Box3().setFromObject(arena.root);
  // Explicit framing points include the structural foot; transient effects do not widen the fit.
  bounds.min.y = 0;
  bounds.max.y = Math.max(bounds.max.y, 1.6);
  let framingPoints = initial.vertices.flatMap((p) => [
    new Vector3(p.x * 1.09, -2.73, p.y * 1.09),
    new Vector3(p.x * 1.09, 2.34, p.y * 1.09),
  ]);
  const gameplayPoints: Vector3[] = [];
  const gameplayFit: HorizontalCameraFit = { points: gameplayPoints, blend: 0, settle: 1 };
  const fitCamera = () =>
    fitArenaCamera(camera, bounds, aspect, framingPoints, FOREGROUND_PADDING, gameplayFit);
  const bloom = createBloom(renderer, scene, camera, menu, mobile);
  container.append(canvas);
  const resize = () => {
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    resolution.reset();
    aspect = width / height;
    motion.layout(aspect);
    gameplayFit.previous = undefined;
    fitCamera();
    renderer.setSize(width, height);
    bloom.resize(width, height);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();
  return {
    canvas,
    environment() {
      const gl = renderer.getContext();
      const debug = gl.getExtension("WEBGL_debug_renderer_info");
      return {
        renderer: debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : null,
        vendor: debug ? String(gl.getParameter(debug.UNMASKED_VENDOR_WEBGL)) : null,
        shadows: renderer.shadowMap.enabled,
        effects: {
          bloom: profile.bloom,
          reflections: profile.reflections,
          environment: scene.environment !== null,
          pixelRatio: renderer.getPixelRatio(),
        },
        webglVersion: String(gl.getParameter(gl.VERSION)),
        maxTextureSize: Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)),
        viewport: { width: container.clientWidth, height: container.clientHeight },
        devicePixelRatio: window.devicePixelRatio,
        drawingBuffer: { width: canvas.width, height: canvas.height },
      };
    },
    get performance() {
      return {
        renderCpuMs,
        gpuMs: gpu.milliseconds,
        gpuSampleId: gpu.sampleId,
        gpuAgeMs: gpu.ageMs,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        triangles: renderer.info.render.triangles,
        drawingWidth: canvas.width,
        drawingHeight: canvas.height,
        resolutionScale: diagnostic?.fixedScale ?? resolution.scale,
        calls: renderer.info.render.calls,
      };
    },
    frameBudget(intervalMs: number, otherCpuMs: number, active: boolean) {
      if (!diagnostic)
        resolution.sample(intervalMs, otherCpuMs, renderCpuMs, gpu.milliseconds, active);
    },
    get titleMoving() {
      return titleMoving;
    },
    transitionTitle(state: MatchState, seat: number, animate: boolean, starting = false) {
      if (lastPresentation) title.capture(arena.captureTransition(lastPresentation));
      title.begin(state, seat, animate, starting);
      if (!animate) {
        fireworks.reset();
        sweep.reset();
      }
      rewards.reset();
      lastFeedbackEvent = -1;
      arena.reset(animate);
    },
    pointFromClient(x: number, y: number) {
      const rect = canvas.getBoundingClientRect();
      return screenToArena(
        camera,
        new Vector2(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2),
      );
    },
    render(state: MatchState, dt: number, options: ViewOptions) {
      const renderBegin = performance.now();
      renderer.info.reset();
      profile = effectsProfile(
        options.quality,
        options.reducedEffects,
        window.devicePixelRatio,
        renderer.capabilities.maxSamples,
        mobile,
      );
      scene.environment = profile.reflections ? environmentTexture : null;
      const pixelRatio = profile.pixelRatio * (diagnostic?.fixedScale ?? resolution.scale);
      if (renderer.getPixelRatio() !== pixelRatio) {
        renderer.setPixelRatio(pixelRatio);
        bloom.resize(Math.max(container.clientWidth, 1), Math.max(container.clientHeight, 1));
      }
      const presentation = title.update(
        state,
        options.humanSeat,
        dt,
        options.reducedEffects,
        options.titleDemo,
      );
      lastPresentation = presentation;
      titleMoving = presentation.moving;
      const displayed = presentation.state;
      arena.update(
        displayed,
        dt,
        {
          ...options,
          ...(diagnostic
            ? {
                floorReflection: diagnostic.floorReflection,
                wallReflections: diagnostic.wallReflections,
              }
            : {}),
          titleTilt: -0.95 * Math.max(0, Math.min(1, (1 - aspect) / 0.4)),
          portrait: aspect < 0.85,
          actorScales: presentation.scales,
          ...(presentation.posts ? { posts: presentation.posts } : {}),
          ...(presentation.pieceScales ? { actorPieceScales: presentation.pieceScales } : {}),
          ...(presentation.protection ? { actorProtection: presentation.protection } : {}),
          ...(presentation.railGain !== undefined ? { railGain: presentation.railGain } : {}),
          ...(presentation.victoryFraming !== undefined
            ? { victoryFraming: presentation.victoryFraming }
            : {}),
          ...(presentation.moving
            ? { cameraAnchor: { x: Math.sin(presentation.yaw), y: Math.cos(presentation.yaw) } }
            : {}),
        },
        (seat, position) => {
          rewards.supply(
            position,
            seat,
            displayed.arena,
            options.humanSeat,
            options.reducedEffects,
          );
        },
      );
      const displayArena = arena.displayArena;
      worldGrid.material.uniforms.dialRadius!.value = dialRadius(displayArena.vertices);
      const litSeats = seatLights(displayed.players, options.humanSeat);
      for (const light of scene.children)
        if (light instanceof PointLight) {
          const id = litSeats[light.userData.slot as number] ?? -1;
          light.userData.seat = id;
          if (id >= 0) light.color.setHex(SEATS[id]!.colour);
          const player = displayed.players.find((p) => p.id === id);
          // Keep the light count stable: changing it recompiles every lit material on Safari.
          light.visible = true;
          light.intensity = 0;
          if (!player?.health.some(Boolean)) continue;
          const seat = fortress(id, displayed.arena);
          light.intensity = 10 * (presentation.scales[id] ?? 1);
          light.position.set(
            seat.anchor.x + Math.cos(seat.direction) * 2.7,
            1.8,
            seat.anchor.y + Math.sin(seat.direction) * 2.7,
          );
          const lightPosition = presentation.lights?.[id];
          if (lightPosition)
            light.position.set(
              lightPosition.x,
              1.8 + 0.7 * (presentation.victoryFraming ?? 0),
              lightPosition.y,
            );
          if (arena.victoryLight && state.winner === seat.id)
            light.position.set(arena.victoryLight.x, 2.5, arena.victoryLight.y);
        }
      const home = fortress(options.humanSeat, state.arena);
      motion.follow(presentation.yaw);
      motion.scale(Math.max(1, ...displayArena.vertices.map((p) => Math.hypot(p.x, p.y) / 15)));
      const paddleOffset =
        state.phase === "playing" && !options.titleDemo
          ? (state.players[options.humanSeat]!.angle - home.direction) / home.halfAngle
          : 0;
      motion.update(
        dt,
        options.reducedEffects,
        paddleOffset,
        options.titleDemo ? 0 : cameraDanger(state, options.humanSeat),
      );
      // Acute star tips have longer wall miters; include the plinth during the reveal.
      const victoryFraming = Math.max(arena.victoryProgress, presentation.victoryFraming ?? 0);
      const border =
        1.09 - 0.06 * Math.max(0, Math.min(1, (1 - aspect) / 0.4)) + victoryFraming * 0.2;
      framingPoints = displayArena.vertices.flatMap((p) => [
        new Vector3(p.x * border, -2.73, p.y * border),
        new Vector3(p.x * border, 2.34, p.y * border),
      ]);
      const menuState = options.menu ?? {
        mode: "hidden" as const,
        count: state.players.length,
        elapsed: 0,
        reduced: options.reducedEffects,
      };
      if (state.phase === "finished" && state.winner !== null) {
        const reveal = options.reducedEffects ? 1 : 1 - Math.exp(-menuState.elapsed * 4);
        const skyHeight = 2.34 + (10 - 2.34) * reveal;
        framingPoints.push(new Vector3(-8, skyHeight, 0), new Vector3(8, skyHeight, 0));
      }
      if (presentation.victoryFraming) {
        const skyHeight = 2.34 + (10 - 2.34) * presentation.victoryFraming;
        framingPoints.push(new Vector3(-8, skyHeight, 0), new Vector3(8, skyHeight, 0));
      }
      bounds.makeEmpty();
      for (const p of displayArena.vertices) {
        bounds.expandByPoint(new Vector3(p.x * 1.09, 0, p.y * 1.09));
        bounds.expandByPoint(new Vector3(p.x * 1.09, 2.34, p.y * 1.09));
      }
      const closerView = coarsePointer.matches && !options.titleDemo && state.phase !== "finished";
      const framingTarget = closerView ? 1 : 0;
      gameplayFit.settle = 1 - Math.exp(-dt * (options.reducedEffects ? 32 : 12));
      gameplayFit.blend = MathUtils.damp(
        gameplayFit.blend,
        framingTarget,
        options.reducedEffects ? 32 : 10,
        dt,
      );
      if (Math.abs(gameplayFit.blend - framingTarget) < 0.001) gameplayFit.blend = framingTarget;
      if (gameplayFit.blend) updateGameplayFraming(gameplayPoints, displayArena, presentation);
      fitCamera();
      arena.placeTitle(camera, container.clientWidth, container.clientHeight);
      rewards.showRoundCue(state, menuState, camera, container.clientWidth, container.clientHeight);
      const paused = Boolean(menuState.settings?.open);
      skyline.update(dt, paused, options.reducedEffects, options.musicPulse, options.musicPitches);
      sweep.advance(dt, paused, options.reducedEffects);
      for (const event of state.events) {
        if (event.id <= lastFeedbackEvent) continue;
        lastFeedbackEvent = event.id;
        if (!options.reducedEffects) {
          sweep.hit(event, options.humanSeat);
          if (event.type === "elimination")
            skyline.celebrate(event.position.x, event.position.y, SEATS[event.seat]!.colour);
        }
        if (creditedPlayerKill(event, options.humanSeat))
          fireworks.celebrate(event.position, SEATS[options.humanSeat]!.colour);
        if (!options.titleDemo)
          rewards.impact(event, options.humanSeat, state, options.reducedEffects);
      }
      rewards.update(dt, options.reducedEffects, displayed, options.humanSeat);
      fireworks.update(
        dt,
        state.phase === "finished" && state.winner === options.humanSeat,
        options.reducedEffects,
        SEATS[options.humanSeat]!.colour,
        options.quality,
      );
      controls.update(
        menu.update(menuState, dt, container.clientWidth, container.clientHeight),
        state.players.length,
      );
      resultText.update(menuState, dt, container.clientWidth, container.clientHeight);
      settingsControls.update(menu.settingsTargets, menuState.settings?.open ?? false);
      const pulse = options.musicPulse ?? 0;
      advanceGridDye(worldGrid, dt, options.reducedEffects || Boolean(menuState.settings?.open));
      worldGrid.material.uniforms.musicGain!.value = musicLight(
        pulse,
        options.reducedEffects,
      ).gridGain;
      worldGrid.material.uniforms.musicWave!.value = options.reducedEffects
        ? -1
        : (options.musicWave ?? -1);
      gpu.begin();
      bloom.render(dt, options.reducedEffects, pulse, options.quality, diagnostic?.bloom ?? true);
      gpu.end();
      renderCpuMs = performance.now() - renderBegin;
    },
    dispose() {
      observer.disconnect();
      controls.dispose();
      settingsControls.dispose();
      gpu.dispose();
      bloom.dispose();
      rewards.dispose();
      resultText.dispose();
      menu.dispose();
      arena.dispose();
      disposeLighting();
      disposeEnvironment();
      disposeScene(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
