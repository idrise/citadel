import { qualityStep } from "../rendering/quality";
import { changeSetting } from "./settings-change";
import { BUILD_INFO, LOCAL_DIAGNOSTICS, REDDIT_BUILD } from "../app/build-info";
import { createPerformanceReport, browserEnvironment } from "./performance-report";
import { downloadJSON } from "./download-json";
import {
  createFrameCapture,
  type FrameSample,
  type FrameDiagnostics,
  type FramePhase,
} from "./frame-diagnostics";
import { createDebugLevels, debugLevelStep } from "./debug-levels";
import { levelBriefingTiming } from "./briefing-timing";
import { levelStartCue } from "./level-start-cue";
import { levelDifficulty } from "../simulation/difficulty";
import { roundSeed } from "./round-seed";
import {
  createProgressRecorder,
  MAX_REPLAY_TOKENS,
  type Demotion,
  type LevelResult,
} from "./progression";
import { createRoundObserver, type RoundTotals } from "./round-observer";
import { createDesktopInput } from "../input/desktop";
import { createEmbeddedDesktopInput } from "../input/embedded-desktop";
import { createTouchInput } from "../input/touch";
import { enterMobileFullscreen, fullscreenActive } from "../input/fullscreen";
import { createViewport } from "../rendering/viewport";
import type { ViewOptions } from "../rendering/arena-view";
import { SEATS } from "../rendering/palette";
import { ARENA, fortress, type PlayerCount } from "../simulation/arena";
import { createMatch, stepMatch } from "../simulation/match";
import { PICKUP_NAMES } from "../simulation/supplies";
import { alive, type GameEvent, type MatchState } from "../simulation/types";
import { createServeBuffer } from "./serve-buffer";
import { createFixedClock } from "./fixed-clock";
import { createTitleDemo } from "./title-demo";
import { createSettings, matchOptions, type GameSettings } from "./settings";
import { createGameMusic, type MusicSnapshot } from "../audio/music-session";
import type { SceneAction } from "../rendering/scene-menu";

export interface SessionSnapshot {
  state: MatchState;
  seed: number;
  humanSeat: number;
  level: number;
  bestLevel: number;
  replayTokens: number;
  lossLevel: number;
  introDuration: number;
  previousLevel: number | undefined;
  demotion: Demotion | null;
  paused: boolean;
  started: boolean;
  notice: string;
  music: MusicSnapshot;
  totals: RoundTotals;
  initialSettings: GameSettings | null;
  endingTime: number;
  titleMoving: boolean;
  titleDemo: { state: MatchState; running: boolean } | null;
  debug: boolean;
  ballOwners: ReadonlyMap<number, number>;
}
export function createSession(
  container: HTMLElement,
  seed: number,
  humanSeat: number,
  onSnapshot: (snapshot: SessionSnapshot) => void,
  count: PlayerCount = 4,
  onSceneAction: (action: SceneAction) => void = () => {},
  level = 1,
  onComplete: (result: LevelResult) => void = () => {},
  initialLossLevel = level,
  initialPreviousLevel?: number,
  onSettings: (settings: GameSettings) => void = () => {},
  onResetProgress: () => void = () => {},
) {
  const diagnostics = createFrameCapture(LOCAL_DIAGNOSTICS);
  const host = window as Window & {
    __citadelPerformance?: () => FrameDiagnostics;
  };
  const previousDiagnostics = host.__citadelPerformance;
  const readDiagnostics = diagnostics
    ? () => ({
        ...diagnostics.snapshot(),
        audio: music.diagnostics(),
        build: BUILD_INFO,
      })
    : undefined;
  if (readDiagnostics) host.__citadelPerformance = readDiagnostics;
  let pausedEvidence: {
    frames: FrameDiagnostics;
    audio: ReturnType<ReturnType<typeof createGameMusic>["diagnostics"]>;
    graphics: ReturnType<ReturnType<typeof createViewport>["environment"]>;
    context: ReturnType<typeof reportContext>;
  } | null = null;
  const mark = (type: string, detail?: string) =>
    diagnostics?.mark({
      atMs: performance.now(),
      type,
      ...(detail === undefined ? {} : { detail }),
    });
  function performanceReport() {
    if (!diagnostics) throw new Error("Performance capture is available only in local builds");
    return createPerformanceReport({
      build: BUILD_INFO,
      frames: pausedEvidence?.frames ?? diagnostics.snapshot(),
      audio: pausedEvidence?.audio ?? music.diagnostics(),
      graphics: pausedEvidence?.graphics ?? viewport.environment(),
      browser: browserEnvironment(),
      context: { ...(pausedEvidence?.context ?? reportContext()), paused },
    });
  }
  function reportContext() {
    const displayed = started ? state : titleDemo.state;
    return {
      seed,
      supplySeed,
      tick: displayed.tick,
      simulationSeconds: displayed.elapsed,
      level,
      initialSeats: count,
      liveSeats: displayed.players.filter(alive).length,
      arenaShape: displayed.arena.variant ?? "classic",
      phase: displayed.phase,
      paused,
      settings: { ...settings },
    };
  }
  let previousFrame: Omit<FrameSample, "intervalMs"> | undefined;
  const debug = createDebugLevels();
  let rosterOverride: PlayerCount | null = null;
  let savedLevel = level;
  let bestLevel = 0;
  let replayTokens = MAX_REPLAY_TOKENS;
  let supplySeed = roundSeed(window.location.search, undefined, "supplySeed");
  let state = createMatch(seed, count, ARENA.startingPieces, supplySeed, levelDifficulty(level));
  let titleDemo = createTitleDemo(state);
  let demotion: Demotion | null = null;
  let resultFor = createProgressRecorder(humanSeat, level);
  const viewport = createViewport(
    container,
    humanSeat,
    state.arena,
    (action) => {
      if (action === "start") start();
      else if (action === "back") returnToTitle();
      else {
        if (action === "options") {
          menuSuppressed = true;
          settingsOpen = true;
          setPaused(true);
        }
        onSceneAction(action);
      }
    },
    {
      action(action) {
        if (action === "pause") setPaused(true);
        else if (action === "resume") resume();
        else if (action === "restart") returnToTitle();
        else if (action === "resetProgress") {
          debug.exit();
          rosterOverride = null;
          savedLevel = 1;
          pendingLossLevel = 1;
          pendingPreviousLevel = undefined;
          bestLevel = 0;
          replayTokens = MAX_REPLAY_TOKENS;
          demotion = null;
          resetRound(levelDifficulty(1).playerCount, humanSeat, 1, true);
          onResetProgress();
        } else if (action === "report" && LOCAL_DIAGNOSTICS) {
          downloadJSON(
            performanceReport(),
            `citadel-performance-${BUILD_INFO.buildId}-${state.tick}.json`,
          );
        } else if (action === "benchmark" && LOCAL_DIAGNOSTICS) {
          window.open(
            new URL(`${import.meta.env.BASE_URL}diagnostics.html`, window.location.href),
            "_blank",
            "noopener,noreferrer",
          );
        } else music.unlock();
      },
      change(key, value) {
        if (!Number.isFinite(value)) return;
        settings = changeSetting(settings, key, value);
        music.configure(settings);
        mark("settings", JSON.stringify(settings));
        onSettings(settings);
        present([], 0);
        report();
      },
    },
  );
  const serveBuffer = createServeBuffer();
  const clock = createFixedClock();
  let observer = createRoundObserver(count);
  let paused = true;
  let started = false;
  let continuationLevel = level;
  let pendingLossLevel = initialLossLevel;
  let pendingPreviousLevel = initialPreviousLevel;
  let previousLevel = initialPreviousLevel;
  let lossLevel = initialLossLevel;
  let introDuration = 1.5;
  let endingTime = 0;
  let menuSuppressed = false;
  let settingsOpen = false;
  let notice = "Defend your three containers. Last fortress standing wins.";
  let settings = createSettings(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  let initialSettings: GameSettings | null = null;
  let lastTimestamp = 0;
  let lastReport = 0;
  let frame = 0;
  const music = createGameMusic(seed, humanSeat);
  const syncSoundtrack = () => {
    const ambient = !started || state.phase === "finished";
    music.setAmbient(ambient);
    music.setPlaying(ambient ? !document.hidden && document.hasFocus() : !paused);
  };
  syncSoundtrack();
  let touchMode = window.matchMedia("(pointer: coarse)").matches;
  const titleDemoRunning = () =>
    !started && !settingsOpen && !document.hidden && document.hasFocus();
  const report = () =>
    onSnapshot({
      state,
      seed,
      humanSeat,
      level,
      bestLevel,
      replayTokens,
      lossLevel,
      previousLevel,
      introDuration,
      demotion: debug.active ? null : demotion,
      debug: debug.active,
      paused,
      started,
      notice,
      totals: observer.snapshot(),
      initialSettings,
      endingTime,
      titleMoving: viewport.titleMoving,
      titleDemo: started ? null : { state: titleDemo.state, running: titleDemoRunning() },
      ballOwners: observer.owners(),
      music: music.snapshot(),
    });
  const setPaused = (value: boolean) => {
    if (diagnostics && value && !paused)
      pausedEvidence = {
        frames: diagnostics.snapshot(),
        audio: music.diagnostics(),
        graphics: viewport.environment(),
        context: reportContext(),
      };
    if (!value) pausedEvidence = null;
    mark(value ? "pause" : "resume");
    paused = value;
    if (started && state.phase !== "finished") {
      menuSuppressed = value;
      settingsOpen = value;
    }
    if (value && started && state.phase !== "finished") music.silence();
    else syncSoundtrack();
    input.clear();
    serveBuffer.clear();
    touch.clear();
    if (value) input.release();
    if (value) touch.release();
    clock.reset();
    previousFrame = undefined;
    lastTimestamp = 0;
    present([], 0);
    report();
  };
  const makeInput = () =>
    REDDIT_BUILD
      ? createEmbeddedDesktopInput(
          viewport.canvas,
          humanSeat,
          () => setPaused(true),
          () => settings.mouseSensitivity,
          () => state.arena,
        )
      : createDesktopInput(
          viewport.canvas,
          humanSeat,
          () => state.players[humanSeat]!.angle,
          () => setPaused(true),
          () => {
            if (started && state.phase !== "finished") setPaused(true);
          },
          () => settings.mouseSensitivity,
          () => state.arena,
        );
  const input = makeInput();
  const makeTouch = () =>
    createTouchInput(
      viewport.canvas,
      humanSeat,
      () => state.players[humanSeat]!.angle,
      () => state.arena,
    );
  const touch = makeTouch();
  const abort = new AbortController();
  window.addEventListener(
    "keydown",
    (event) => {
      const delta = debugLevelStep(event);
      if (delta === null) return;
      if (delta === "exit") {
        if (!debug.active) return;
        event.preventDefault();
        debug.exit();
        resetRound(count, humanSeat, savedLevel, true);
        return;
      }
      event.preventDefault();
      resetRound(count, humanSeat, debug.move(delta, level), true, true);
      start();
    },
    { signal: abort.signal },
  );
  let hadFullscreen = fullscreenActive();
  const fullscreenChanged = () => {
    const active = fullscreenActive();
    if (hadFullscreen && !active && started && state.phase !== "finished") setPaused(true);
    hadFullscreen = active;
  };
  document.addEventListener("fullscreenchange", fullscreenChanged, { signal: abort.signal });
  document.addEventListener("webkitfullscreenchange", fullscreenChanged, { signal: abort.signal });
  window.addEventListener(
    "pointerdown",
    (event) => {
      if (!started || paused) {
        if (event.pointerType === "touch") touchMode = true;
        else if (event.pointerType === "mouse") touchMode = false;
      }
    },
    { capture: true, signal: abort.signal },
  );
  // Browsers require a user gesture even for the quiet title arrangement.
  const unlockTitle = () => {
    if (!started && music.snapshot().status !== "playing") music.unlock();
  };
  for (const event of ["pointerup", "keydown"])
    window.addEventListener(event, unlockTitle, { capture: true, signal: abort.signal });
  const loseFocus = () => {
    setPaused(true);
    music.silence();
  };
  window.addEventListener("blur", loseFocus, { signal: abort.signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) loseFocus();
    },
    { signal: abort.signal },
  );
  const animate = (timestamp: number) => {
    const frameBegin = diagnostics ? performance.now() : 0;
    const intervalMs = lastTimestamp ? timestamp - lastTimestamp : 0;
    if (diagnostics && previousFrame) {
      diagnostics.record({ ...previousFrame, intervalMs });
      if (
        previousFrame.drawingWidth !== viewport.canvas.width ||
        previousFrame.drawingHeight !== viewport.canvas.height
      )
        mark("drawing-buffer", `${viewport.canvas.width}x${viewport.canvas.height}`);
    }
    const simulationBegin = performance.now();
    const delta = lastTimestamp ? Math.min((timestamp - lastTimestamp) / 1000, 0.1) : 0;
    lastTimestamp = timestamp;
    const events: GameEvent[] = [];
    const demoRunning = titleDemoRunning();
    const demoEvents = demoRunning ? titleDemo.advance(delta) : [];
    if (!demoRunning) titleDemo.pause();
    if (!paused && state.phase !== "finished")
      clock.advance(delta, () => {
        state = stepMatch(
          state,
          serveBuffer.read(state, humanSeat, touchMode ? touch.read() : input.read()),
          matchOptions(settings, humanSeat, level),
        );
        events.push(...state.events);
        for (const event of state.events) {
          if (event.type === "arrival")
            notice = `Another ball joins the arena. ${state.balls.length} balls in play.`;
          if (event.type === "damage")
            notice = `${SEATS[event.seat]!.name} lost a piece. ${alive(state.players[event.seat]!) ? "Revenge serve." : "Fortress eliminated."}`;
          if (event.type === "powerup" && event.power)
            notice = `${SEATS[event.seat]!.name} activated ${PICKUP_NAMES[event.power]}`;
        }
      });
    const simulationMs = performance.now() - simulationBegin;
    const audioBegin = performance.now();
    const result = started ? resultFor(state) : null;
    if (result && !debug.active) onComplete(result);
    const observed = observer.observe(events, state.balls);
    const startCue =
      started && !paused ? levelStartCue(state.phase, state.countdown, state.elapsed) : null;
    music.observe(
      { elapsed: state.elapsed, balls: state.balls.length, alive: state.players.map(alive) },
      observed,
      startCue,
    );
    syncSoundtrack();
    if (started && state.phase === "finished" && !paused) endingTime += delta;
    const audioMs = performance.now() - audioBegin;
    present(started ? observed : demoEvents, paused && started ? 0 : delta);
    viewport.frameBudget(
      intervalMs,
      simulationMs + audioMs,
      demoRunning || (!paused && state.phase === "playing"),
    );
    if (state.phase === "finished" || !alive(state.players[humanSeat]!)) {
      input.release();
      touch.release();
    }
    if (timestamp - lastReport > 80 || events.some((event) => event.type === "victory")) {
      lastReport = timestamp;
      report();
    }
    if (diagnostics) {
      const phase: FramePhase = document.hidden
        ? "hidden"
        : !started
          ? "title"
          : paused
            ? "paused"
            : state.phase === "playing" && state.morph
              ? "morph"
              : state.phase;
      if (previousFrame?.phase !== phase) mark("phase", phase);
      for (const event of events)
        if (
          [
            "damage",
            "elimination",
            "victory",
            "arrival",
            "supply",
            "collection",
            "powerup",
          ].includes(event.type)
        )
          diagnostics.mark({
            atMs: performance.now(),
            tick: event.tick,
            type: event.type,
            detail: String(event.seat),
          });
      const displayed = started ? state : titleDemo.state;
      previousFrame = {
        simulationMs,
        audioMs,
        ...viewport.performance,
        level,
        balls: displayed.balls.length,
        atMs: timestamp,
        phase,
        tick: displayed.tick,
        simulationSeconds: displayed.elapsed,
        seats: displayed.players.filter(alive).length,
        frameCpuMs: performance.now() - frameBegin,
      };
    }
    frame = requestAnimationFrame(animate);
  };
  function present(events: GameEvent[], dt: number) {
    const human = state.players[humanSeat]!;
    const home = fortress(humanSeat, state.arena);
    music.steer(
      started && !paused && alive(human)
        ? (human.swipe?.velocity ?? 0) * Math.min(1, (human.swipe?.remaining ?? 0) / 0.1)
        : 0,
      (human.angle - home.direction) / home.halfAngle,
    );
    const musicVisuals = music.visuals();
    const view: ViewOptions = {
      humanSeat,
      titleDemo: !started,
      ballOwners: started ? observer.owners() : titleDemo.owners(),
      menu: {
        touch: touchMode,
        debug: debug.active,
        settings: {
          open: settingsOpen,
          diagnostics: LOCAL_DIAGNOSTICS,
          touch: touchMode,
          showPause: started && !paused && state.phase !== "finished",
          needsSound: started && !paused && music.snapshot().needsGesture,
          effectsVolume: settings.effectsVolume,
          musicVolume: settings.music ? settings.musicVolume : 0,
          mouseSensitivity: settings.mouseSensitivity,
          graphicsQuality: qualityStep(settings.effectsQuality),
          level,
          bestLevel,
        },
        mode: menuSuppressed
          ? "hidden"
          : !started
            ? "title"
            : state.phase === "finished"
              ? state.winner === humanSeat
                ? "victory"
                : "defeat"
              : state.phase === "countdown"
                ? "level"
                : alive(human)
                  ? "hidden"
                  : "spectating",
        level,
        bestLevel,
        replayTokens: debug.active ? undefined : replayTokens,
        lossLevel,
        previousLevel,
        introDuration,
        demotion: debug.active ? null : demotion,
        count,
        elapsed: endingTime,
        reduced: settings.reducedEffects,
      },
      quality: settings.effectsQuality,
      preview: false,
      slowdown: settings.slowdown,
      reducedEffects: settings.reducedEffects,
      musicPitches: settings.musicLights ? musicVisuals.pitches : undefined,
      serveTimeout: settings.serveTimeout,
      musicPulse: settings.musicLights ? musicVisuals.pulse : 0,
      musicWave: settings.musicLights ? musicVisuals.phase : -1,
    };
    viewport.render({ ...(started ? state : titleDemo.state), events }, dt, view);
  }
  present([], 0);
  frame = requestAnimationFrame(animate);
  report();
  const start = () => {
    if (touchMode && !REDDIT_BUILD) void enterMobileFullscreen();
    mark("start");
    initialSettings ??= { ...settings };
    lossLevel = debug.active ? level : pendingLossLevel;
    previousLevel = debug.active ? debug.previous : pendingPreviousLevel;
    introDuration = levelBriefingTiming(
      level,
      lossLevel,
      previousLevel,
      !debug.active && demotion?.to === level ? demotion.from : undefined,
      debug.active,
    ).duration;
    state = { ...state, countdown: introDuration };
    // Rebase event IDs while the visible demo actors hand over to the opening poses.
    if (!started) viewport.transitionTitle(state, humanSeat, true, true);
    started = true;
    settingsOpen = false;
    menuSuppressed = false;
    music.unlock();
    setPaused(false);
    if (touchMode) touch.capture();
    else input.capture();
  };
  function resume() {
    settingsOpen = false;
    if (touchMode && started && !REDDIT_BUILD) void enterMobileFullscreen();
    menuSuppressed = false;
    if (!started) {
      present([], 0);
      report();
      return;
    }
    music.unlock();
    setPaused(false);
    if (state.phase !== "finished" && alive(state.players[humanSeat]!)) {
      if (touchMode) touch.capture();
      else input.capture();
    }
  }
  function returnToTitle() {
    const target = debug.active ? savedLevel : continuationLevel;
    debug.exit();
    resetRound(count, humanSeat, target, true);
  }
  function resetRound(
    nextCount: PlayerCount,
    nextSeat: number,
    nextLevel: number,
    animate: boolean,
    keepCapture = false,
  ) {
    nextCount = rosterOverride ?? levelDifficulty(nextLevel).playerCount;
    nextSeat = Math.min(nextSeat, nextCount - 1);
    mark("reset");
    pausedEvidence = null;
    supplySeed = roundSeed(window.location.search, undefined, "supplySeed");
    const nextState = createMatch(
      seed,
      nextCount,
      ARENA.startingPieces,
      supplySeed,
      levelDifficulty(nextLevel),
    );
    viewport.transitionTitle(nextState, nextSeat, animate);
    // Debug navigation keeps the current lock: browsers can reject an immediate re-lock.
    if (!keepCapture) {
      input.release();
      touch.release();
    }
    count = nextCount;
    humanSeat = nextSeat;
    level = nextLevel;
    lossLevel = debug.active ? level : pendingLossLevel;
    previousLevel = debug.active ? debug.previous : pendingPreviousLevel;
    state = nextState;
    titleDemo = createTitleDemo(nextState);
    started = false;
    settingsOpen = false;
    paused = true;
    menuSuppressed = false;
    continuationLevel = nextLevel;
    endingTime = 0;
    initialSettings = null;
    notice = "Defend your three containers. Last fortress standing wins.";
    observer = createRoundObserver(count);
    resultFor = createProgressRecorder(humanSeat, level);
    serveBuffer.clear();
    input.resetSeat(humanSeat);
    touch.resetSeat(humanSeat);
    music.resetRound(humanSeat);
    syncSoundtrack();
    clock.reset();
    previousFrame = undefined;
    lastTimestamp = 0;
    present([], 0);
    report();
  }
  return {
    performanceReport,
    start,
    unlockAudio: () => music.unlock(),
    pause: () => setPaused(true),
    resume,
    restart() {
      resetRound(count, humanSeat, level, true);
    },
    nextRound(nextLevel: number) {
      seed = (seed + 1) >>> 0;
      resetRound(
        count,
        humanSeat,
        debug.active ? debug.move(state.winner === humanSeat ? 1 : 0, level) : nextLevel,
        true,
      );
      start();
    },
    configureRoster(
      nextCount: PlayerCount,
      nextSeat: number,
      nextLevel: number,
      testOverride = false,
    ) {
      savedLevel = nextLevel;
      continuationLevel = nextLevel;
      if (testOverride) rosterOverride = nextCount;
      // Results update the saved next challenge while the current attempt keeps playing/celebrating.
      if (!testOverride && started) return false;
      if (nextCount === count && nextSeat === humanSeat && nextLevel === level) return false;
      resetRound(nextCount, nextSeat, nextLevel, true);
      return true;
    },
    configureProgress(
      next: Demotion | null,
      nextLossLevel = level,
      nextPreviousLevel?: number,
      nextBest = bestLevel,
      nextReplayTokens = replayTokens,
    ) {
      bestLevel = nextBest;
      replayTokens = nextReplayTokens;
      demotion = next;
      pendingLossLevel = nextLossLevel;
      pendingPreviousLevel = nextPreviousLevel;
      if (!started) {
        lossLevel = nextLossLevel;
        previousLevel = nextPreviousLevel;
      }
      present([], 0);
      report();
    },
    configure(next: GameSettings) {
      mark("settings", JSON.stringify(next));
      settings = next;
      music.configure(next);
      present([], 0);
    },
    dispose() {
      if (readDiagnostics && host.__citadelPerformance === readDiagnostics) {
        if (previousDiagnostics) host.__citadelPerformance = previousDiagnostics;
        else delete host.__citadelPerformance;
      }
      cancelAnimationFrame(frame);
      abort.abort();
      input.dispose();
      touch.dispose();
      music.dispose();
      viewport.dispose();
    },
  };
}
export type GameSession = ReturnType<typeof createSession>;
