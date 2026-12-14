# CITADEL — PLAN.md

**Status:** Shared design in progress; confirmed rules and provisional prototype experiments distinguished below.  
**Updated:** 23 November 2026\
**Genre:** Fast, competitive, polygon-arena paddle/ball survival  
**Target:** Understandable, tense matches that usually resolve in approximately **two minutes**. Difficulty is ramped as the game goes on.
**Players:** 2–16 seats as an experimental local test ceiling, initially **one human and the remaining seats filled by bots**\
**Delivery order:** **Desktop browser + mouse + bots → mobile browser + touch + bots → multiplayer P2P → secure public matchmaking**  
**Hosting:** Static game on GitHub Pages; Cloudflare matchmaking/signalling only in the final phase

> **Product rule:** Prove that the game is fun against bots *before* spending time finding human testers, building mobile controls, or running network infrastructure. The first externally playable build is a single-player-versus-bots desktop web game.

Documentation note (22 November 2026): current contributor/deployment instructions
are in [CONTRIBUTING.md](CONTRIBUTING.md); condensed behavior and review limits are
in [DOCS.md](DOCS.md). Historical work records below retain the original paths of
reports/captures formerly stored under `docs/`; those committed files are available
in Git history, not the current working tree. New captures use ignored
`artifacts/reviews/`. Milestone approval gates are unchanged.

---

## 1. Product vision and decisions

This takes inspiration from the immediacy of *Warlords*, the luminous geometry and motion of *Geometry Wars*, and the depth, edge treatment and controlled bloom associated with *Tron*. This is a 3D presentation over 2D gameplay. The camera feels alive through a small bat-driven shimmy and danger zoom, returning to exact neutral when the bat is centred. Autonomous orbit/tilt/breathing drift was removed following the 14 November playtest. Camera movement is presentation-only and must never steer a stationary mouse or alter simulation. It must be an **original-looking game**, not a remake using existing franchise assets.

One player occupies each defensive sector of a shared arena. Each player has a **thick, curved paddle** moving along a fixed arc in front of **three initial visible, destructible containers**, with extra containers collected from temporary falling supplies. Balls travel across the arena. Paddles return them to play and can impart spin. A ball must **physically collide with a remaining health piece** to destroy it. That piece disappears with a clear graphical flourish; the ball bursts and returns to the **damaged defender's paddle** for a revenge serve, provided they survive. Passing the paddle or crossing its rail alone causes no damage. Losing all remaining containers eliminates a player. **Last survivor wins.**

The desired game loop is simple: **move → aim a deflection → launch/return → survive escalating pressure → rematch**. A non-gamer should understand the fundamental objective within one round, without reading a manual.

### Explicit decisions from design discussions

| Area | Decision |
|---|---|
| Primary validation | One human versus **1–5 bots**; no other people needed |
| First platform | Desktop web, primarily mouse input |
| Next platform | Mobile web, touch drag and tap-to-launch |
| Final platform phase | Online multiplayer, followed by random matchmaking |
| Player counts | Level-owned 2–16 participants, never three at the start; levels 1–20 cap at seven; seeded weighted variety favours six; final cap awaits review |
| Arena topology | 2: rectangle; 3–4: square board; 5–16: regular polygons; symmetrical level variants |
| Camera | **Perspective RTS view**, behind the selected human fortress, about 38° down; centred neutral, symmetric bat shimmy and danger zoom |
| Artwork | Procedural geometry only; **no surface textures** |
| Visual style | Dark frosted reflective volumes with saturated neon tracing their edges, localised bloom and softened procedural reflections |
| Health | Three initial physical containers; hit landed supply containers with the last-struck ball to add health. Supplies arrive during the opening minute, then stop. Survivors grow slightly and spring together after damage |
| Damage | Physical collision destroys exactly the struck health piece with a graphical flourish; no nearest-piece substitution |
| Next serve after damage | Damaged defender receives the ball for a revenge serve if still alive; elimination fallback remains open |
| Elimination/winner | No health left = eliminated; last survivor wins |
| Aiming | Captured relative mouse movement; keyboard alternative; touch later |
| Presentation | Full viewport Three.js scene with quiet current/best level and roster status; no DOM HUD; scene title/Start and victory/rematch; compact Settings |
| Serving | Mouse click / Space / Enter initially; mobile tap later |
| Pacing | Adrenaline first: start with one ball and add balls over time; roughly two minutes remains a tuning target |
| Current ball tuning | Radius 0.187 (10% larger), speed 24 units/s (double the first prototype); provisional extra-ball interval 15s and cap four |
| Shot reach | Every defender can attack both adjacent rivals and bank off both walls beside their bat |
| Client/runtime | Strict TypeScript; Three.js/WebGL; fixed-step 2D simulation |
| Offline hosting | GitHub Pages (static HTML/CSS/JS only) |
| Multiplayer | WebRTC DataChannels; one browser is authoritative host; *no dedicated simulation server* |
| Matchmaking | Later: Cloudflare Workers + Durable Objects, queues by preferred total player count |
| Security | Public broker treated as untrusted/abusable from its first public release |

**Superseded direction:** The older plan suggested Colyseus/Node as a central authoritative game server and introduced multiplayer before mobile. Both are **replaced** by the order and P2P architecture above. Keep the simulation independent so a dedicated authoritative server remains a possible future response to cheating or scale, but **do not build one now**.

### Intentionally unresolved design choices

Do not quietly make these permanent rules without a review:

1. **Shot attribution:** The user requested visible last-hit attribution during M07/M08: balls and trails now take the last striker's colour, with coral for the default human. Review readability and success feedback in play. Attribution never determines the post-damage serve recipient: the damaged surviving defender still receives the revenge serve.
2. **Serve allocation:** Choose fair initial serves and the recipient after an eliminating hit. Prototype default: seeded initial selection; after an elimination, choose a surviving seat by seeded selection, unless the match has ended. These defaults need review. Ordinary non-eliminating damage always gives the damaged defender the serve.
3. **Damage geometry:** Choose whether health pieces are crystals, blocks, spheres or another distinctive extruded form at the M01 review. Every one must be individually readable.
4. **Escalation tuning:** User feedback during M01 explicitly calls for a 10% larger ball, double its initial speed and timed additions of extra balls for adrenaline. Prototype default: radius 0.187, speed 24, one initial ball and another every 15 playing seconds, capped at four. The 15-second interval and cap are provisional tuning choices. M06 revisits pacing evidence; it must preserve this agreed direction unless reviewed with the user.
5. **Two-player layout proportions:** Rectangle defenders are at the centres of opposite short ends, not two corners of a four-player arena. Tune length/width experimentally.
6. **Ties and the final simultaneous hit:** Define a deterministic policy, then validate its feel.
7. **End-of-life fortress:** After elimination the paddle stops defending and no health remains. At three survivors the square holds its shape and the surviving defenders keep their corners. If a larger board is still moving toward the square, it completes that transition with a vacant corner. At two survivors the board morphs directly to the rectangle. This rule applies to every level and arena variant. Board changes usually take 2.4 seconds. Posts retract in up to 160 ms, the walls move with fortress travel capped at six units per second, and posts rise in 240 ms. Longer moves extend the reshape. A retarget starts from the current shape and skips retraction if the posts are already underground. Empty sectors remain traversable, live balls move with the floor and current outer walls rebound them. Final victory is immediate.

### Prototype intuitions — provisional, to be judged by playing

These are starting experiments authorised for the prototype, not permanent design decisions:

- **Feel:** Start with precise, responsive defence and deliberate contact-position aiming, then explore escalating arcade pressure. The balance between precision, survival and targeting rivals is still open.
- **Movement:** Accumulate captured horizontal mouse deltas into a bounded bat-angle target, with a maximum paddle speed; start without pronounced acceleration lag. A late save should initially feel like moving too late rather than fighting momentum. Keyboard uses the same speed limits.
- **Aiming and bat curvature:** The bat's curved face is independent of its travel rail: rail radius 4.4, bat-face radius 1.55 and a standard half-angle chosen to retain the original 2.032-unit chord span. Rendering and swept collision use the same shape. Contact normals plus a bounded contact-offset adjustment govern returns. Serve aiming doubles the paddle-centre angle relative to the bisector, capped to an inward ±1.45-rad fan on boards up to six seats. Bat travel is fitted against the real curved shape and current wall planes in every layout, leaving 0.015 units beyond its physical thickness; no ball-radius margin or two-player corner-sector cap. This permits attacks and wall banks without unreachable rail-end gaps. The optional serve marker was retired following 18 November feedback; curved/banked forecasts were removed on 14 November. Actual serve direction has no random spread. The user-requested M03/M04 swipe experiment now uses a maximum 1.4 rad/s curve decaying at 1.8/s (under 45° total), with 100ms of fading recent-motion tolerance and visible spin bands/trail. This replaces the initially imperceptible curve at the user's request; speed and held-bat aim remain intact and it awaits review.
- **Piece placement and gaps:** User feedback replaces the long fixed health arc with a compact two-row formation inside the fortress. A destroyed piece leaves a real gap, but remaining pieces can subsequently move into that space under damped spring attraction and soft separation. Only an actual collision with a surviving piece causes damage; never substitute nearest-piece damage. Survivors gradually grow by 3.5% of their original size per loss, capped at 24.5%. Visible position and scale must match authoritative moving colliders. Initially paddles can intercept from either side so returning balls do not require an invisible exception. Review whether deeper rebounds are interesting or confusing.
- **Aim help:** Following 18 November feedback, player-facing guides stay off and the Guide On/Off control is removed. The retired saved serve-marker choice is ignored without changing volume, sensitivity or progress. Pressure slowdown remains independent and off by default. This supersedes the 14 November optional serve-direction setting and M02 preview experiment.
- **Approach slowdown:** M02 feedback rejects routine delay. Keep optional **pressure-only relief**, off by default: detect two separated incoming catches within 0.45 seconds which demand a rapid move, and arm only the later arrival. It retains normal speed until the near-defence band, then uses a bounded 55% travel factor. Preserve the first catch's timing and ordinary bat responsiveness; maintain the existing speed cap. Latched relief can survive the first catch, and clears on departure/contact/exit/disable/elimination. Exclude paths already intercepted by another object and avoid triggering for shots one bat pose can cover. Apply equally to humans/bots; compare neither / preview / pressure-only / both. Thresholds remain reviewable and must be revisited with future spin.
- **Serve rhythm:** Click to launch during a short ready window, followed by automatic launch to prevent indefinite holding. The deadline is tunable; test whether it gives a satisfying revenge opportunity without breaking the rally's rhythm.
- **Early elimination:** Prototype a clear result with immediate rematch available; spectating bots is optional. Record time until human elimination separately from total match length.

The first useful review is hands-on: does moving feel right, can the player place a return deliberately, and is breaking a piece satisfying? Avoid resolving every tuning question in prose before testing.

---

## 2. Arena geometry and presentation

### Topology

| Seats | Arena | Defender positions |
|---|---|---|
| **2** | Rectangle | Midpoints of opposite **short** sides; inward-facing curved rails |
| **3–4** | 20 × 20 world-unit square before level variants | One fortress per occupied corner, with one corner vacant at three players |
| **5** | Regular pentagon | Five vertices |
| **6** | Regular hexagon | Six vertices |
| **7–16** | Larger regular polygons, experimental | One fortress per vertex; camera and resource budgets follow the roster |

Derive fortress anchors, arc centre, rail radius, allowed paddle angles, wall endpoints and ball spawn locations from one arena specification. The arena transitions gradually when eliminations require a new board. Stable seat IDs retain their colours and health. A fortress sits *behind* its curved defence rail, towards its vertex or anchor. M01 established the four-player square.

### Rendering contract

- **No imported image textures, decals, sprites, photographed materials, raster skyboxes or HDRIs in the game world.** Use procedural meshes, extrusion, curves, emissive geometry, material properties, optional analytic shaders and instancing. An image atlas is permitted **only** if measured to improve particle performance. Bloom, antialiasing and reflection render targets are technical buffers, not artwork. Procedurally captured neon light cards may provide rough-metal reflections; do not add image/HDRI assets.
- Use a responsive **perspective RTS camera** over genuinely extruded 3D geometry. The camera sits behind the selected human fortress, looking toward the arena centre at about 38° above the playing plane. Changing human seat rotates the view and selects the correct translucent foreground walls. Gameplay physics stays 2D in a separate coordinate plane. Captured relative mouse input is independent of camera projection. Bat offset drives a symmetric shimmy up to about ±1°, with a 3% dead zone and damped return to exact neutral; approaching danger adds up to 2% zoom. There is no autonomous yaw, tilt or breathing drift. Reserve roughly 6% viewport height below the complete front wall/plinth through danger zoom; keep the menu controls anchored and fit the reflected title over the centre of the projected arena floor, inside the wall opening. Freeze the current pose on pause or reduced effects/motion without snapping or accumulating a hidden jump. Camera motion cannot change the bat target. This supersedes the earlier orthographic and autonomous-orbit views.
- Paddles, arena borders, health pieces and balls have visible **thickness, bevels and height separation**. The M01 baseline includes a deep raised plinth, taller health pieces/bats, directional/contact shadows and **restrained bloom**, not just emissive colours. Use solid, bevelled, full-height outer walls with translucent camera-facing panels so incoming balls stay visible. Rear interior faces and the floor capture softened actual scene reflections. Use a custom antialiased edge shader to boost creases where adjacent face normals differ by at least 35°, initially 3–4.5 CSS pixels wide; do not trace coplanar triangulation or smooth facets. Walls have opaque extruded caps, shoulders, feet and supports around recessed faces, initially 2.22 units high and 0.96 units deep. Keep glow contribution restrained as edge width increases, and preserve ball readability behind opaque structure with a faint occluded-ball ghost. Genuine 3D height is an M01 requirement, not deferred aesthetic polish for M07. Reduced effects disables bloom.
- Surround the raised arena with a subdued procedural neon ground grid, below the plinth, stretching into the distance. Use finer cells with stronger major lines, distance fading and derivative filtering to suppress distant aliasing. Tie-dye colour bands drift across the exterior grid while the lines stay fixed in world space and outside camera-framing bounds. Pause and reduced effects hold the current colours. Reduced effects retains the grid without bloom.
- Thick edges and high-contrast silhouettes remain crisp under bloom. Strongest visual emphasis: ball → defended opening → paddle → remaining health.
- Make each player distinct by **colour plus a geometric mark/shape**, not by colour alone. Include reduced-bloom/reduced-flash options.
- Effects are geometry-first: line arcs, sparks, shards, rings, ball trails and impacts. Particle instancing is encouraged. Don't polish every effect before the basic game is fun.
- A local player's return displays `SAVE!` when moving the bat intercepts a shot that would first hit one of their exposed capsules within 320 ms with the bat held at its start-of-tick position. `NICE!` appears when a ball last touched by the local player destroys a rival capsule. Both cues start above the local bat and use the same animation. A collected supply displays `+1` when the capsule transfer reaches its fortress. The rewards use procedural lettering captured at startup and can appear together. The local rewards fade in and accelerate toward the camera, with a sweep of light across the lettering. Each cell emits bloom from a tile anchored at its upper-left corner that grows from one to three display pixels per side as the spacing increases. Rival supply awards stay near their fortresses. Reduced effects keeps `+1` stationary and hides `SAVE!` and `NICE!`.
- M01 requires a four-seat screenshot and desktop gameplay capture. Once other layouts arrive in M05, screenshots of **2, 4 and 6 seats** are mandatory at relevant visual gates, along with a desktop gameplay capture. Camera framing must eventually support narrow/mobile screens without hiding the threats.

The previously discussed sketch is a **layout reference**, not a requirement to render flat. It is not currently present in this workspace: do not claim a visual match without seeing it. Until it is available, use the written corner positions and health-behind-curved-rail relationship, and identify this limitation at review.

---

## 3. Gameplay and simulation contract

### Core simulation

- Pure TypeScript, fixed timestep; prefer a **120 Hz physics step as a starting experiment**, and measure it. `nextState = step(state, inputs, dt)` contains gameplay decisions; rendering and sound consume events/state but do not determine collisions.
- 2D ball movement, swept/continuous collision detection against polygon walls, moving curved paddles and the actual remaining health-piece collision shapes. The defence rail is not a damage trigger. Fast balls must not tunnel. Define deterministic ordering for multiple impacts in one step and cap collision iterations to prevent loops.
- Active balls use relative swept circle collisions on a shared tick clock with world contacts. Equal-mass normal impulses exchange signed spin, retaining last-striker credit. Restore each ball's paced speed at the tick boundary; ready balls never collide. Stable IDs break exact ties, with bounded collision and overlap-recovery work.
- Paddles move along a bounded arc with limited angular speed and optional tunable acceleration; start with responsive tracking as described above. The requested bat angle is a **target**, not an instantaneous teleport. An off-centre contact can aim a shot even when the paddle is stationary.
- Paddle movement can impart **spin/curvature** based on tangential paddle velocity, contact offset and incoming direction. Curvature has bounded magnitude and decay; zero-spin must behave predictably. Make dangerous trajectories legible; show shot attribution only if it adds useful information without clutter.
- Damage requires a swept collision with an intact health piece at its current simulated position and radius; sweep relative to piece movement, not just its end position. Destroy exactly that piece, emit its destruction effect, consume the active ball and put it into a short attached/ready-to-serve state at the damaged defender if they survive. Crossing the defence arc or a missing piece causes no damage. Resolve simultaneous piece contacts deterministically; one ball can destroy at most one piece before returning. If the defender is eliminated, apply the explicitly labelled prototype serve fallback above; never attach a ball to an eliminated seat or serve after match end.
- After losing a container, a surviving human or bot's entire remaining bank is invulnerable for two playing seconds, starting at the swept hit's sub-tick time. Protected containers rebound balls without taking damage or consuming the ball; they preserve its rally clock and striker credit. Rebounds and pickups do not extend the deadline. A soft owner-coloured pulse identifies the bank; reduced effects uses a steady tint. Pause freezes both the timer and cue. A final-container loss still eliminates normally.
- Elimination at zero health; removed players can spectate. Edge cases include last piece lost simultaneously, serve recipient eliminated while another ball is active/returning, balls trapped near geometry and no survivors.
- Levels drop a power at eight playing seconds, then every 20 playing seconds until the round ends. The supply seed sets the cycle order of Multiball, Shield and Gravity Warp and their placement. Health supplies use a separate opening-minute budget. A landed Multiball or Gravity Warp activates on contact even if the last striker has since been eliminated. Shield requires a living last striker. Each power lasts seven playing seconds. See [PICKUPS.md](PICKUPS.md) for the effect and tuning details.
- Start each round with **one ball**, then add one every **15 playing seconds** to a provisional default cap of **four**, as requested during M01 hands-on feedback. Ball radius is **0.187** and speed **24 units/s**, respectively 10% larger and twice the initial prototype values. Expose arrival interval (5–30s) and cap (1–8) in the experiment panel. Pausing/countdown never advance arrivals. Balls do not collide with each other in this prototype. One click launches at most one queued ball, while each ball still has an automatic deadline; eliminating a defender reassigns their pending serves. Keep zero-spin behaviour and all ball IDs deterministic.
- Player count follows the level tuning file; keep assistance choices compact. Bot strength follows saved adaptive levels 1–100, with a level card before the opening ball; there is no difficulty selector. Starting health is three containers, augmented by temporary collectible supplies. Keep pacing experiments in the existing advanced panel.

### Input progression

**Desktop now:** Start/Resume captures the mouse using Pointer Lock. Horizontal relative movement changes a bounded target angle on the curved track, independent of screen edges and camera motion; primary click launches an attached ball. A/D or Left/Right steer; Space/Enter launch. Escape/P pauses and releases capture; focus loss or browser capture loss also pauses and clears input. Resume requires an explicit click. The Three.js canvas fills the viewport during play, with only a quiet scene-rendered current-level/player-count and personal-best indicator; there is no surrounding DOM HUD. Render the CITADEL title, Start and win/loss/rematch in the Three.js scene. Starting rosters come from level formulas/overrides; there is no player-count selector. Retain nonvisual accessible status and the compact Pause settings panel by explicit user choice. A human victory keeps presentation alive with neon-shader fireworks and a finite musical resolution; it never opens an automatic DOM result popup. Pause controls sit in a small corner panel; H hides/restores them for unobstructed screenshots while simulation remains paused. The human can choose a fortress in Settings while testing geometry.

**Mobile:** Pointer Events and capture support relative drag and tap-to-launch. Drags, long presses and cancellations do not serve. The procedural title/results use phone-sized layouts, and a safe-area pause button provides settings access. Canvas gestures suppress page scrolling; settings remain scrollable. Rotation clears a held drag, and backgrounding pauses until explicit resume. M09 review determines whether a dedicated launch target is needed.

**12 November pointer-response amendment:** The owner explicitly requested almost
immediate mouse following even if it increases the movement limit. Human mouse
and touch targets now follow at up to 16 rad/s; keyboard and bot movement remain
3.2 rad/s. This supersedes the earlier identical-cap experiment. Swept collisions
still use actual simulated paddle movement.

All devices feed the same versioned **`PlayerIntent`** (e.g. desired angle or angular motion + `launch`). The simulation applies identical movement caps regardless of device.

### Bots are first-class, not placeholders

Bots arrive **before** advanced polish and before mobile/networking:

- One human can fill any seat in a 2–6 player local game; all other seats are bots.
- Bots use the **same public game state and intent interface as a human**, with no wallhack/future-state privilege beyond a limited, explicit prediction horizon.
- Include a basic intercept/deflect controller in M01 so the interaction can be played immediately; refine it in later milestones. Give bots reaction delay, imperfect estimates, bounded paddle speed and sensible serve timing. The owner now requests **100 adaptive levels**, replacing configurable Beginner/Standard/Expert choices. Start at level 1 and persist progress locally. Wins advance at least one level, with calibrated streak jumps capped at five; three replay tokens are available initially. Each failure spends one; a failure at zero tokens demotes one level and restores three. Wins reset the balance to three. Level 1 is the floor (an exhausted failure refills without demotion) and 100 the ceiling. Time away never changes the level or skill weighting. Announce demotions on results and at the next introduction. Level 100 uses the strongest legal visible-state controller with no deliberate error; earlier levels use slower, less accurate prediction, serve aim and shot/curve planning. Show LEVEL 01 as reflected world geometry rising from and sinking into the floor during the existing opening countdown. Each attempt also freezes the level-driven ball cap (2–16), arrival interval (6–2 s), ball speed (17–34), pickup budget (0 until level 5, rising to 7) and physical bat width (135% down to 70% of standard). Each level starts with one serve. The second ball is available from level 1 and further balls unlock at 3/8/15/21/34/48/54/61/67/74/81/87/94/100. Health pickups unlock at 5/20/35/50/65/80/95. All players share the width, and player settings cannot override this progression.
- Bot randomness is seeded for repeatable test runs. Instrument who takes damage, causes deflections, survives and wins, plus mean/median duration. Bots must not all make exactly the same decisions.
- Use separate match test seeds, not hand-scripted victories. One human vs five bots must be playable locally with **no network or account**.
- The same bots can later fill unoccupied multiplayer seats, take over a disconnect or support practice. Their behaviour belongs in the pure simulation module (`apps/web/src/simulation` initially; extract `packages/simulation` when useful), not networking/UI.

### Pacing hypothesis

A **two-minute match** is the product target, not a fixed timer that awards a winner. Aim for an understandable opening, increasing pressure and a decisive final stretch. At M06 compare at least three ramps (increasing speed, adding balls, changing defensive pressure, hybrid), guard against infinite rallies, and test whether two-player and six-player games both end naturally. A playtest median near **120 seconds** is the initial hypothesis; do not turn a bot-only result into a claim about human retention. With three initial containers each, a two-seat match needs at least three damaging hits to produce a winner; six seats need at least fifteen, plus collected supplies. The new supply/progression rules require renewed human pacing review. Do not assume one speed/ball-count ramp fits every arena. Report distributions separately by player count, including human survival time, rally length and time spent waiting to serve. Do not make the opening prototype meet the two-minute target at the expense of understandable play.

---

## 4. Prove the idea before expanding it

### First genuinely playable milestone: **M01**

Build a small four-player game immediately: one human, three basic bots, one initial ball with timed additions, physical health pieces, revenge serves, elimination and rematch. Use modest procedural 2.5D presentation. M02–M04 refine controls, physics and rules; M05 broadens the proven interaction to all five layouts and meaningful bot difficulties. Immediately evaluate: "Would I voluntarily play three more rounds?" If not, fix the core interaction before expanding layouts, advanced polish, mobile or multiplayer.

### First release candidate for outside feedback: **M08**

A static URL with a procedural 3D **CITADEL** title, **START**, −/+ total-player controls (2–6), and a scene rematch after a brief celebration. Initially share with a few friends *only when wanted*, for feel feedback—not for organising multiplayer sessions.

**Instrument locally without a backend:** round duration, chosen arena, ball count, human-versus-bot wins, number of replays, deaths by breach location, paddle-hit rate and pause/focus interruptions. Display diagnostics in a developer panel; avoid invasive telemetry or requiring accounts. For external tests, opt-in anonymous metrics or a short voluntary feedback form can be considered separately.

**Validation questions (decision gates, not promises):**

1. Can someone understand the paddle/health/ball-return rule within a round?
2. Is aiming with the mouse gratifying and is deliberate spin learnable?
3. Does the physical hit feel deserved, is the destroyed piece obvious, and does the revenge serve feel like a useful response?
4. Is the game still legible with 4 and 6 defenders?
5. Do repeat games feel meaningfully different rather than random or exhausting?
6. Does ramping produce typical rounds around two minutes without punishing good defence arbitrarily?
7. Are bots beatable but worth replaying, with difficulties perceptibly different?

**Suggested provisional go/no-go tests:** Complete at least ten solo sessions across 2/4/6 layouts; confirm no stuck balls or broken elimination/serve logic. Ask a handful of optional desktop testers to play three rounds each; record confusing moments and whether they choose to rematch. Adjust thresholds based on actual feedback. If the loop does not work, **rework the core prototype and M02–M07** rather than pushing on to mobile or public networking.

---

## 5. Technical architecture

### Phase A and B: entirely local, static game

```text
GitHub Pages / static dev server
  └─ Browser
      ├─ React Pause settings + nonvisual status; title/results are scene geometry
      ├─ Three.js/WebGL2 (procedural 2.5D rendering)
      ├─ Desktop mouse + keyboard / later mobile touch adapter
      ├─ Pure fixed-step simulation
      │   ├─ Arena/rails/collision
      │   ├─ Balls, spin, health, elimination, escalation
      │   └─ Bots (all non-human seats)
      └─ Local session statistics / replay diagnostics
```

Preferred stack: **strict TypeScript + Vite+**, pnpm as the package manager, React for Pause settings/nonvisual status, Three.js/WebGLRenderer and composer/bloom, Vite+'s Vitest integration with co-located tests, Playwright for browser flows, and GitHub Actions for CI/Pages deployment. Prefer Vite+'s integrated format/lint/typecheck tooling rather than maintaining a parallel ESLint/formatter setup. Use `vp dev`, `vp check`, `vp test` and `vp build`; project-local invocation through `pnpm exec vp` is acceptable. Pin the toolchain/runtime and commit the lockfile. If an actual compatibility blocker requires standalone tools, document it and review the exception rather than silently abandoning Vite+. Use small composable pure functions, immutable state transitions where practical, straightforward functional modules and no large framework of abstract classes. WebGL2 is the primary compatibility target; WebGPU is not required.

**GitHub Pages notes:** Vite must use the correct asset base for a project subpath, or deploy to a custom root domain. For private room URLs later, choose a static-host-friendly router (hash routes, query links, or a verified fallback), not an assumed SPA server rewrite. Browser-side environment variables are public; never ship broker/TURN secrets in client assets.

### GitHub Actions and GitHub Pages — required from M01

Create `.github/workflows/ci.yml` and `.github/workflows/pages.yml` with the M01 scaffold, rather than waiting until M08:

- **CI:** Run on pull requests and default-branch pushes. Set up the pinned Vite+ toolchain with `voidzero-dev/setup-vp` at an exact release or commit, install locked dependencies, then run `vp check`, non-interactive unit tests and `vp build`. Add browser smoke tests as they become available.
- **Pages:** Support manual `workflow_dispatch` and default-branch pushes. Build and validate the selected revision before publishing; PRs never publish. Use the official `actions/configure-pages`, `actions/upload-pages-artifact` and `actions/deploy-pages` actions, with a deployment job depending on a successful build/check/test job. Pin action versions at implementation time.
- Publish only the game build output directory. Use `contents: read` by default and grant `pages: write` / `id-token: write` only to the deployment job. Use the `github-pages` environment, deployment concurrency and a reported site URL.
- Configure the Vite asset base for the actual repository Pages path; verify a production preview under that path, including assets and refresh/navigation. Never hardcode a guessed repository owner or URL.
- The publishing workflow is explicitly requested. Once the repository and Pages are configured and publishing is enabled, successful default-branch pushes or an intentional manual run publish the game. Do not introduce another per-release approval prompt. Creating/pushing a remote repository or changing its settings still requires an instruction covering that action; this plan edit itself does not perform those actions.
- M01 review must distinguish a locally validated workflow from an actual successful GitHub run and live-site check. If no remote exists yet, deliver the workflow and record the missing repository/Pages setup honestly.

References: [Vite+ commands](https://www.viteplus.dev/guide), [Vite+ CI setup](https://www.viteplus.dev/guide/ci), [GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages). Recheck supported versions when implementing.

### Phase C: P2P gameplay + minimal Cloudflare control plane

```text
                        GitHub Pages
                       static game bundle
                              |
              +---------------+---------------+
              |               |               |
         Browser A        Browser B        Browser C ... (2–6)
         elected host      peer client      peer client
         sim + bots        input/render     input/render
              |<========== WebRTC DataChannels ==========>|
              |                                              
              +------ Cloudflare Worker API -----------------+
                             |
                    Durable Objects
                    matchmaking queues
                    room/signalling lifecycle
```

- **One browser is authoritative for each match.** It executes the same simulation as offline, including bots and match timing. Other players send bounded input intents, render state with interpolation and predict *only* local non-authoritative paddle presentation where useful.
- **Star topology for six seats:** Five peer connections to the host is the preferred initial design, not 15 fully meshed connections. The host pays additional outbound traffic/CPU. Test realistic consumer connections and mobile constraints.
- **WebRTC DataChannels:** Consider an unreliable/unordered channel for frequent state snapshots and a reliable/ordered channel for important round events and resync. The precise protocol is decided via latency tests. Authenticate each negotiated channel with a match-specific token after signalling; never believe a client-reported hit, damage or winner.
- **Cloudflare is not the simulation server:** Workers/Durable Objects handle admission, queueing, match allocation, ephemeral session tokens and WebRTC offer/answer/ICE exchange only. Once connected, simulation packets go client-to-client or through TURN when P2P fails.
- **STUN/TURN:** STUN assists NAT traversal; TURN is needed for some restrictive networks. TURN can incur bandwidth charges. Direct P2P may reveal players' network addresses to other peers; a **relay-only privacy option** trades cost/latency for hiding direct IP candidates. Treat connection failure explicitly in the UI; don't claim universal P2P reachability or zero cost.
- **Host selection:** Prefer a connected, stable, low-latency browser; all selection inputs are untrusted hints. Test what happens when it quits, sleeps or loses connectivity. For a ~2-minute casual match, a clear match-abandoned fallback may be preferable to complicated migration initially. Later host migration must carry an authoritative snapshot, input sequence, ownership and match clock, and handle divergent peers.
- **Limits:** An authoritative P2P host can cheat by manipulating its runtime. A secure matchmaking broker reduces abuse **of the broker**, not cheating **inside the hosted match**. Do not introduce public ranked ladders or prizes that imply trustworthy competitive results until this is solved.

### Repository shape

```text
apps/
  web/                 Vite + React + Three.js; offline first
  broker/              Cloudflare Worker + Durable Objects (only in late phase)
packages/
  arena/               Pure polygon/rail/fortress geometry
  simulation/          Fixed-step physics, health, bots, pacing, replays
  protocol/            Types, validators, message versions (added for networking)
  testing/             Optional shared replay/load fixtures (only if useful)
tooling/fixtures/     Small reviewed regression data
artifacts/reviews/    Generated manual captures (ignored)
README.md             Player-facing game description
CONTRIBUTING.md       Development, checks and publishing
DOCS.md               Condensed behavior, tuning and review limits
AGENTS.md              Working conventions, if used with Codex
PLAN.md                This file
```

Only create a package when it reduces real coupling. **Do not create an `apps/server` Colyseus application** as a dependency of the agreed design.

### Nonfunctional criteria

- Local play works offline after assets have loaded; networking failures cannot affect solo mode.
- Desktop aims for **60 FPS**, measured on real hardware; 120 Hz simulation is a candidate, not a promise. Establish mobile performance budgets during mobile milestones.
- Snapshot/replay tests detect unintended gameplay changes. Use explicit event IDs and deterministic tie-break ordering. Cross-browser determinism is a test target, not assumed guaranteed.
- Performance and accessibility: reduced bloom, motion and particles, clear health indication, keyboard-only path, muted sound support and contrasting player identifiers. Full mobile quality decisions happen after desktop validation.

### Older-machine optimisation track

Older computers are slowing down during play. The cause is not yet established:
TypeScript's types are removed at build time, so the browser runs JavaScript, and
rendering, GPU bandwidth, simulation, audio, allocation or startup can each be
the limiting factor. Profile first; do not rewrite the game in another language or
lower the simulation rate on the assumption that either will fix it. Preserve
game rules, responsive controls, procedural art and the visual hierarchy.

This is a separately requested optimisation track, **not** an approval of M09 or
a change to the normal milestone resume order. P01–P04 are proposed reviewable
checkpoints; begin one only when the owner requests it, record its results here,
prepare coherent task-related changes and stop for review before proceeding.
Ask for explicit commit authorisation before committing, as required by `AGENTS.md`.
Coordinate physical mobile measurements and accessibility with M10 rather than
claiming that this track completes M10. M09's existing review and device gates
remain open.

**Existing evidence and tools:** `window.__citadelPerformance()` records a bounded
local window of frame intervals, simulation, audio, render CPU submission,
optional asynchronous GPU duration, resolution scale, level, ball count and draw
calls. There are Low/Medium/High and reduced-effects profiles, adaptive resolution,
and `tooling/review-stutter.mjs` and `tooling/mobile-simulation-benchmark.ts`.
Prior Mac tests did not reproduce the reported Windows slowdown; the earlier
mobile draw-call reduction and adaptive resolution are starting points, not proof
that older desktop hardware is fixed. GPU timing may be unavailable; a missing
sample is unknown, not zero. Diagnostic data stays local.

**P01 — Reproduce and establish a baseline** (Blocked: affected Windows machine
and physical phone/tablet measurements unavailable). Build a repeatable
production-build benchmark and a short capture guide for the affected machine.
Record browser/version, OS, CPU/GPU if available, display and viewport size, DPR,
refresh rate, power mode, quality settings, build revision, and whether hardware
acceleration is active. Use fixed seeds and repeatable inputs for menu/start,
normal 2/4/6-seat play, a sustained six-seat level-100/sixteen-ball stress case,
impacts/elimination and rematch. Measure warm startup separately from steady play;
repeat runs and report median, p95/p99 frame intervals, long-frame counts and
durations, simulation/audio/render CPU, available GPU timings, draw calls,
resolution scale and allocation/GC or long-task evidence where supported. Record
sample counts and scenario duration; use at least 60 seconds of active steady play
per sustained scenario, excluding loading, pauses and background time. Compare
quality levels, reduced effects and a controlled lower render resolution; isolate
bloom/reflections/shadows/audio only through reproducible diagnostic experiments.
Use GPU timers asynchronously without blocking; distinguish CPU submission from
GPU completion, frame pacing, and browser scheduling. Capture a profiler trace on
the affected machine when possible. Do not infer a bottleneck from FPS alone.

**Acceptance:** A checked-in procedure and results identify the dominant measured
costs or explicitly state what remains unknown, with repeatable commands, raw
local evidence and device limitations. Establish an actual before baseline on the
reported older machine if available; otherwise mark that gate blocked and use
available machines only for preliminary investigation. Define the exact scenarios
and proposed device-specific targets for owner review. **STOP: REVIEW REQUIRED — P01.**

**15 November P01 work record:** The owner reports approximately 15 FPS on a
friend's Windows PC in Chrome; that computer is not currently accessible.
`docs/PERFORMANCE_BASELINE.md` provides a production-build benchmark and a
Windows/physical-device capture guide. Preliminary 60-second active-play
captures on the available M2 Pro cover 2/4/6-seat desktop High/Low and emulated phone/tablet
level 100. The latter reached 14 balls, not a sustained 16. Desktop High incurred
more rendering work than Low on this Mac, but both ran at the display limit; the
Windows bottleneck remains unknown. Raw samples and limitations are recorded in
`docs/reviews/performance-p01/`. More repeat runs, isolated effects,
the 16-ball fixture and real-device measurements remain outstanding. Do not claim
the slowdown is fixed or P01 accepted. M09/M10 status is unchanged.
Validation: `vp check` passed after correcting a test type error; the full
`vp test run` passed 554 tests, and the focused summary tests passed after that
type-only correction. Root production build passed with its existing chunk-size
advisory. `git diff --check` passed. No game or visual behaviour was changed.

**16 November diagnosis-plan refinement (proposal only):** players still report
serious performance problems that the owner cannot reproduce. The owner requested
a plan, not another optimisation implementation. `docs/PERFORMANCE_DIAGNOSIS_PLAN.md`
refines P01 around a one-click local report, build identity from the served bundle,
phase/event-aware evidence, paired diagnostic workloads and affected-player
captures. First proposed checkpoint: accessible report export with bounded,
validated context and instrumentation overhead checks. Follow with the smallest
scripted comparison supported by a real report, then a measured fix. Access to
one particular unavailable Windows PC does not block this tooling or reports from
other affected volunteers; that original device remains unverified. Existing
P01 evidence, the scoped rendering fix and P03/P04 gates remain as recorded.
No runtime work, commit, push, deployment or milestone advance is authorised by
this planning request.

**16 November audio symptom refinement (planning only):** the owner reports a
player seeing about 70 FPS with stuttering audio. Treat this as a separate symptom
from sustained low graphics FPS. Source inspection shows 40 ms music look-ahead,
a 15 ms ticker and a late-step rejection guard; scheduler starvation is a concrete
hypothesis, not a diagnosis. The diagnosis plan now prioritises music/effects and
output-path comparisons, audio scheduling headroom and rejected-step evidence,
and native audio-render/output profiling. Any look-ahead or latency change is a
proposed measured experiment that must retain responsive live effects and musical
timing. No runtime audio change, release or milestone progression was performed.

**16 November implementation work record (owner authorised):** The owner requested
implementation of the diagnostic plan and an audio-stutter improvement, then
explicitly requested shadow removal and confirmed 200 ms music look-ahead. This
supersedes the planning-only scope above. Accessible REPORT/TEST actions now
provide preserved pre-pause evidence and a separate seeded diagnostic page with
quality/audio/individual-pass comparisons, 2/3/4/6-seat and rounded-board choices,
sustained sixteen-ball and scripted-morph fixtures, and Stop/background cleanup.
Music schedules 200 ms ahead while live effects retain their short native-clock
path. Shadow rendering/casting/receiving is disabled; reflections remain. Optional
native underrun counters are distinct from late score-step counters. Under 54
controlled 80 ms interruptions, the old 40 ms schedule dropped 28 steps; 200 ms
dropped zero. Neither run reported native underruns on this Mac. This protects an
observed scheduling weakness without claiming the player's output dropouts fixed.
The isolated sixty-second sixteen-ball High/Low capture completed, but a short
rounded three-player morph run exposed a 200–250 ms render-submission stall on this
Mac. That remains an explicit P02 investigation lead, not a fixed transition.
See `docs/PERFORMANCE_DIAGNOSTICS_REVIEW.md` for evidence, commands, checks and
remaining limits. Audio and shadow checkpoints were independently validated and
committed locally. P01's affected-device gate, M09/M10, P02/P03/P04 acceptance,
push and deployment remain unchanged. **REVIEW REQUIRED — P01.**

**16 November CI timeout follow-up:** The owner supplied a CI failure where the
arena-variant determinism test exceeded its default five-second limit. Split its
15 roster/level replay pairs into individually named parameterised tests, keeping
all seeds, simulation steps, state comparisons and zero-collision-cap assertions.
The global timeout and game code are unchanged. The focused suite passes with a
stricter one-second per-case limit (slowest local replay pair: 333 ms). `vp check`,
all 610 unit tests and the `/citadel/` production build pass; the build retains its
existing large-chunk advisory. The remote CI rerun remains pending.

**17 November audio resource audit (owner requested):** The supplied Windows
benchmark reported native underruns despite zero late music steps and at least
144 ms of score scheduling headroom. Low graphics reduced the native counters
(2,019 to 76 events after warm-up) but the owner heard no improvement. Audited the
native interactive context, Tone worker/graph and bounded instrument ownership.
Added a developer Chromium probe for actual callback-buffer size, sampled native
audio render capacity, context/graph counts and existing benchmark counters.
Short isolated M2 Pro probes had no underruns; sampled capacity peaked at 71.8%
with drawing disabled. Balanced changed the actual callback buffer from 8 to
10 ms here. No music, live feedback latency, driver policy or game setting was
changed. `docs/AUDIO_RESOURCE_REVIEW.md` records measurements, limitations and
commands for the missing Windows DSP-capacity capture. All 613 unit tests passed.
The original large Windows input is not staged or committed. This audit does not
complete P01/P02 or approve later milestones.

**17 November crowd removal (owner feedback):** The owner reports never hearing
the synthetic crowd and considers its cost unjustified. Removed its full native
graph, cheer generation and crowd-only score ducking, plus obsolete helpers and
audition cases. Damage drums, live feedback, success/victory gestures, layered
score and 200 ms scheduling remain. Matched shortened M2 Pro captures show native
filters 96→20 and sampled median audio capacity 18.8%→9.9% with graphics, and
16.9%→12.0% without drawing; both before/after captures had zero native underruns.
This does not establish that the Windows output fault is fixed. All 618 unit
tests, eight live feedback auditions, ten offline auditions and five native
browser checks passed.
`docs/CROWD_REMOVAL_REVIEW.md` retains evidence and limits. Also corrected absolute
HTML build-entry resolution so local development dependency scanning works.
The original Windows input remains excluded from commits; no push/deployment or
milestone advancement is authorised.

**P02 — Remove measured bottlenecks** (Not started; depends on P01 evidence).
Prioritise the largest verified causes and compare each change against the same
baseline. Candidate investigations include expensive reflection/bloom/shadow passes
and render-target sizes; redundant draw calls, scene updates and geometry work;
fixed-step collision/bot workload and temporary allocations; audio scheduling;
and shader compilation or synchronous work at Start. These are hypotheses, not a
mandate to change every system. Reuse resources and batch work where measurements
justify it. Keep the fixed-step and collision/replay contracts, simulation and
rendering separation, visual accessibility, and gameplay timing intact. Any
quality trade-off or proposed simulation-rate change requires explicit review.

**Acceptance:** Before/after results for each targeted scenario on the same
hardware, browser, resolution and settings, with a trace or measurement tying the
gain to the change. Unit-test changed code thoroughly, including resource lifecycle
and behavioural edge cases; run deterministic simulation/replay regressions and
relevant browser flows. Capture matched visual evidence for presentation changes.
Report regressions and costs as well as gains. **STOP: REVIEW REQUIRED — P02.**

**15 November targeted optimisation:** The owner requested low-hanging fixes
despite the unavailable Windows machine. Health-piece caps and bases now share
one geometry and outline per piece. On the available M2 Pro, matched desktop
six-seat p95 draw calls fell 1,089→972; emulated phone 665→619 and tablet
667→619. Frame pacing was unchanged near 60 Hz and GPU timings were mixed, so no
Windows or mobile FPS gain is claimed. `docs/PERFORMANCE_OPTIMISATION_REVIEW.md`
records results, rendered evidence, checks and limitations. P01 remains blocked;
this scoped fix does not complete or approve P02 or the device gates.

**16 November health-cap follow-up:** The owner requested removal of the bright
middle-cap highlight. Health trim now uses high roughness, low metalness and no
clearcoat so all three tops retain a dark face with a neon rim. The combined
geometry and shared materials remain. Matched 2/4/6-seat renders and reduced
effects were inspected; a phone-sized production capture is included in
`docs/reviews/health-caps/`. Seven focused health/supply unit tests, six native
Chromium presentation/touch tests, `vp check`, root build and `git diff --check`
passed; the existing build chunk-size advisory remains. Physical-device gates
and milestone approval status are unchanged.

**P03 — Graceful quality on constrained hardware** (Not started; depends on P01,
and on P02 where applicable). Evaluate the existing quality presets and adaptive
resolution against observed bottlenecks; add or adjust controls or adaptation only
where measured. GPU-bound and CPU-bound workloads need different remedies. Keep
player choice persistent and accessible; adaptation must be bounded and stable,
avoid oscillation and visible jumps, recover gradually, and never change physics,
input sensitivity, layout, or the meaning of reduced-motion/flash preferences.
Do not force expensive probing or identify a device by a fragile hardware label.

**Acceptance:** Meaningful unit tests cover thresholds, warm-up, cooldown,
recovery, pauses, missing GPU timings and user overrides as applicable. Matched
2/4/6-seat renders and actual gameplay show readable balls, paddles and health at
each supported quality; measured stress runs show adaptation responding to its
intended bottleneck without degrading unrelated workloads. **STOP: REVIEW REQUIRED — P03.**

**P04 — Validate and protect the gains** (Not started; depends on P02/P03).
Retest the original affected older computer and at least one other available
desktop configuration, including integrated graphics where available; include
physical mobile results under M10 when devices are available. For the agreed
normal-play scenarios aim for 60 FPS (16.7 ms per frame), report p95 and p99 as
well as median, and separately disclose stress-case and startup stalls. Agree
achievable numerical thresholds against the P01 baseline rather than promising
unmeasured hardware a fixed result. Verify sustained play, input responsiveness,
focus/background recovery and repeated rematches; report power/thermal conditions
where relevant. Keep a reproducible benchmark and useful non-flaky correctness
tests in the repository. Performance thresholds in automated environments are
diagnostic unless run on controlled hardware with a justified tolerance.

**Acceptance:** Before/after report, commands, revisions, device details, raw
results and known gaps; `vp check`, `vp test`, `vp build`, relevant browser tests,
and visual comparisons pass or failures are clearly reported. Provide a local
demo and a specific hands-on review path. The original reported slowdown is only
closed after a real-machine retest confirms it; unavailable hardware remains an
explicit open gate. **STOP: REVIEW REQUIRED — P04.**

---

## 6. Milestone sequence and approval gates

### Operating contract for Codex or another implementation agent

1. Read `PLAN.md` (and `AGENTS.md` if present). A request to **"do the next milestone"** selects work using the checklist and resume rules below; it does not require the user to remember an ID. Work on that one milestone only; do not silently implement future milestones.
2. Begin with a short implementation checklist. Keep functions focused, strict TypeScript enabled, tests near code, and no unrelated refactors.
3. Run typecheck, lint, relevant tests and production build. Start a usable local demo when appropriate. Never report a test passed unless it ran.
4. Report changes, commands, results, failures, known limits and specific user-review questions. Include screenshots or short recordings when applicable.
5. Finish with **`REVIEW REQUIRED — Mxx`**. **Stop**. Only the user can approve or request amendments; do not self-approve or begin the next milestone.
6. Prepare coherent, scoped checkpoints and ask the user before committing; leave changes uncommitted until explicitly authorised. An explicit request to commit covers its stated scope. Implementation requests, milestone approval and requests to continue do not authorise commits. Record relevant commit IDs and milestone approval separately in the ledger. Explicit `APPROVE Mxx` is sufficient for milestone approval; asking to do the next milestone while Mxx is awaiting review also approves Mxx and authorises the next milestone. In the latter case, finish recording Mxx, preserve any uncommitted task changes, then proceed with the next milestone in the same turn. Approval alone does not authorise starting another milestone. **Never push or manually trigger a remote deployment unless the user explicitly asks.** Milestone requests, approvals and local commits are not permission to push. See `AGENTS.md` for the concise working agreement.
7. No purchasing, public service deployment, secrets creation in shared code, production data migration or unapproved external account actions. The requested GitHub Pages publishing workflow follows the authorisation and trigger policy above; new Cloudflare resources still need explicit authorisation.
8. Preserve the no-textures rule, polygon topology, local-first progression and architecture. Implementation convenience is not permission to reverse those decisions.

**Invocation examples:** `Do the next milestone` or `Implement M01 only from PLAN.md. Follow its acceptance criteria and stop at REVIEW REQUIRED.`

### Milestone checklist and resume rules

**Current position:** On 12 November 2026 the owner explicitly requested full M09 after finding mobile menus too small. M09 is **Awaiting review**: larger procedural title/result layouts, finger-sized controls, touch gestures, safe-area handling, rotation/background lifecycle and complete emulated mobile matches across 2–6 seats are delivered. The owner also authorised much faster mouse following; pointer targets now use a 16 rad/s cap while keyboard and bots retain 3.2 rad/s. Physical phone/Safari validation and M10 performance work remain outstanding. M08 public verification and M06 pacing comparisons remain open. No push or manual deployment is authorised.

Check a milestone only when implemented, validated and approved. A delivered milestone awaiting review remains unchecked; the ledger records that distinction.

- [x] **M01** — First playable four-player prototype, Vite+ scaffold, CI and Pages workflow.
- [x] **M02** — Responsive controls, contact aiming and preview/slowdown comparison.
- [x] **M03** — Collision stress cases, deterministic physics and replay fixtures.
- [x] **M04** — Physical destruction, revenge serves, elimination and result rules.
- [x] **M05** — All 2–6-seat layouts and tuned bot difficulties.
- [ ] **M06** — Spin, multiple balls and pacing decision.
- [x] **M07** — Visual legibility, effects, sound and in-arena cues.
- [ ] **M08** — Desktop MVP release readiness and playtest validation.
- [ ] **M09** — Responsive touch interaction.
- [ ] **M10** — Mobile performance and usability validation.
- [ ] **M11** — WebRTC multiplayer prototype.
- [ ] **M12** — Private rooms and signalling.
- [ ] **M13** — Broker security foundation.
- [ ] **M14** — Public matchmaking.
- [ ] **M15** — Multiplayer reliability and rollout decision.

When asked to **"do the next milestone"**:

1. Read this checklist, the ledger and the current files. Reconcile any stale status against actual evidence; never infer completion from files alone.
2. Resume the lowest-numbered unfinished milestone if it is `In progress` or `Changes requested`. If none is active or awaiting review, start the first unchecked milestone.
3. If the previous milestone is `Awaiting review`, the user's request to move to the next milestone counts as approval to advance, provided its required checks passed and no required acceptance work remains. Record that approval before continuing. Report outstanding failures and finish that milestone instead if it is incomplete; do not treat the request as waiving failures.
4. Set the chosen row to `In progress`, update the current-position line and make a short task checklist from that milestone's acceptance criteria.
5. At handoff, record `Awaiting review` (or `Changes requested`/`Blocked` when accurate), evidence paths, commands/results and remaining issues in the work record below. Keep its checkbox unchecked until approved.
6. On approval, set `Approved`, check the box, record approval/commit and advance the current-position line. Work on no more than the one newly selected milestone per request.

**Allowed ledger statuses:** `Not started`, `In progress`, `Awaiting review`, `Changes requested`, `Blocked`, `Approved`. A blocker must state the concrete dependency and the next useful action.

### M03/M04 archived work record — Approved

- **Milestones:** Relevant M03/M04 work **Approved to advance** on 11 November 2026 by the user's explicit request for M05; previously combined at their request. M02 approved at `854276b`; its evidence remains in `docs/M02_REVIEW.md`.
- **User scope:** “The feel is good so far … flourish and a little curve by moving the bat into the ball. Interpret as you wish.” This authorises combining these milestones and pulling a small swipe curve/destruction polish forward; it does not authorise a new pacing system or other layouts.
- **Latest feedback:** The original spin was difficult to trigger or see. Strengthen the path, permit a brief real-swipe timing window, and show spin on the ball. The user accepted this work to advance to M05; detailed tuning choices remain provisional.
- **Task checklist:**
  - [x] Audit existing CCD/rule coverage; add focused stress, impact-order, replay and render-rate fixtures for remaining M03 gaps.
  - [x] Add a bounded, decaying movement-driven curve, preserve speed and stationary returns, and keep the forecast on the same integrator.
  - [x] Cover final-piece/same-tick/serve-recipient/result edge cases and retain the documented revenge-serve behavior.
  - [x] Replace the small generic damage puff with a readable, procedural, pause-safe/reduced-effects flourish.
  - [x] Run checks, inspect rendered effects/curve examples and document the combined handoff; leave later milestones unstarted.
  - [x] Address spin visibility: stronger curve, 100ms recent-motion tolerance, rotating directional bands and a longer trail; verify actual captured mouse brushes.
- **Evidence:** `docs/M03_M04_REVIEW.md`; 165 unit tests in 25 files, 12 native Chromium browser checks, Pages build and Vite+ checks pass. Seven replay fixtures match across 30/60/144 FPS; five all-bot rounds finish with zero collision caps. Native screenshots and local videos reviewed.
- **Review choices:** Swipe strength/timing tolerance, spin-band readability, breakup/return clarity, seeded elimination fallback and lower-ball-ID final-hit policy remain provisional. M05 now implements the user's layout-morphing note; see its current record below.
- **Constraints:** No added input lag, routine slowdown, hit-stop, artwork textures, remote deployment, push or `gh` usage. Local commits remain frequent. Full M06/M07 remain out of scope; M05 has its own authorised work record.

### M05 archived work record — Approved

- [x] Generate 2–6-seat layouts from one geometry model and thread it through physics, aiming, input and rendering.
- [x] Morph live walls/fortresses gradually after elimination, retaining identities, health, relative control and active balls.
- [x] Add seeded Beginner/Standard/Expert bots with bounded perception/reaction errors and normal intents.
- [x] Add player-count/seat/difficulty selection, results and menu-only developer statistics.
- [x] Validate geometry, CCD, transitions, replay and full rounds/rematches; capture 2/4/6 layouts and gameplay; report ten-round evidence honestly.

- **Evidence:** `docs/M05_REVIEW.md`; 246 unit tests in 40 files, all 22 distinct production native Chromium checks (full run plus focused rerun), Vite+ checks and Pages build pass. Twelve scripted desktop rounds (ten across 2/4/6), twelve seeded bot-only runs with zero collision caps, all-layout screenshots and a real-time six-to-five clip. Latest wall/reach evidence and replay review are in `docs/M05_WALL_REVIEW.md`; human fun approval remains pending.
- **Latest amendments:** User chose regular layouts with minimal movement, requested quicker catch-up and reported bat-end gaps. See `docs/M05_WALL_REVIEW.md`: target rotation minimises survivor travel, matched corners avoid extra temporary walls, and mitered joins/posts track the true outline. Geometry-derived travel reaches both end walls in all layouts; serves remain inward.
- **Transition intuition:** Normally 2.8 seconds, smooth easing, maximum fortress translation 6 units/s. Retargets keep the remaining time, adding only what is needed for the speed bound. A convex moving boundary carries live ball floor coordinates without changing flight velocity/spin; targets and physical pieces follow the fortress. Retarget from the current shape after another elimination. Identity/health/serves persist; the final survivor ends the match immediately. Review fairness, intermediate supports, dimensions and difficulty before considering these permanent.
- **Checkpoints:** `67ddd15` simulation/input; `b63db58` rendering, setup/results, audio compatibility and validation tools; `7618c47` stable bot serve targets during morphs; `80e95b8` minimal/faster wall transitions and full bat reach. No push, deployment or `gh`; the separate AGENTS edit remains unstaged. M06/M07 were unstarted at the M05 handoff.

### Current milestone work record — M07 Approved / M08 local build approved, publication pending

**User approval, 11 November 2026:** “I think 7 and 8 are good.” This approves
M07 and the delivered M08 desktop implementation, including the latest title and
result legibility corrections. M07 is checked complete. M08 retains its open
publication/public-verification tasks and is In progress until those are done;
approval is not evidence of a successful public deployment. External feedback is
still uncollected. Do not start M09, change pacing, push or deploy from this approval.

**Subsequent M07 bloom correction — visual review pending:** The user reported
little glow on the right of the six-player arena. The luminance-only bloom cutoff
rejected saturated colours at emission levels where lime/gold passed. A
cyan-calibrated peak-channel floor now preserves their halos without a blanket
increase in strength or wall haze. Native GPU assertions cover all six colours
and dim-surface rejection; matched 2/4/6 before/after captures are recorded in
`docs/BLOOM_COLOUR_REVIEW.md`. Vite+ check, 284 unit tests / 49 files, Pages build
and four focused production browser checks pass. Gameplay/audio remain unchanged.
This is a follow-up correction to the approved presentation, not a new milestone;
public deployment remains unverified and no push is authorised.

**Latest title amendment:** The user accepted the title geometry and requested a
darker background and placement relative to the camera. `2318be7` separates the
camera-mounted 3D foreground from arena framing, so changing 2–6-player layouts
and background camera motion cannot move the controls. The user subsequently found
end-of-round text unreadable because dimming was title-only. Title, win and loss
menus now share the darker backdrop, keeping foreground lettering bright and
restoring normal brightness for gameplay. Both composer and direct/reduced paths
are covered. 282 unit tests and four focused production browser checks pass for
this correction, following the previous full 27-check run. Native clicks confirm
identical control bounds across every count. Updated screenshots and layout data:
`docs/SCENE_PRESENTATION_REVIEW.md`. Subsequently approved as recorded above; no push, deployment or `gh`.

**11 November checkpoint — delivered locally:**

- [x] Complete 2–6-player solo matches, responsive captured controls, physical eight-piece health, revenge serves, visible swipe spin and minimal-movement arena transitions.
- [x] Deliver thick neon geometry, corrected wall caps/edge fidelity, reflections, exterior grid and effects presets.
- [x] Build layered original techno with event-aligned effects and presentation-only beat lighting; distinguish own loss, rival capsule breaks, credited success and victory.
- [x] Replace landing/result popups with procedural scene menus and victory fireworks; keep advanced settings in Pause.
- [x] Anchor scene controls to their own camera, dim all visible menu backgrounds and restore normal gameplay brightness.
- [x] Provide local preferences, round-statistics export, review captures and repeatable desktop checks.
- [x] Record latest validation: Vite+ check, 282 unit tests / 48 files, `/citadel/` production build and four focused native Chromium browser checks pass. The preceding revision passed the full 27-check browser suite; that full suite was not rerun after the final dimming correction. Existing large-bundle warning remains.

**First-publish checklist — not yet performed:**

12 November visual correction: the owner reported uneven fortress bloom. The
extraction now balances glow luminance across seat hues; native 2/4/6 captures
and measured GPU output are recorded in `docs/BLOOM_COLOUR_REVIEW.md`. Review
the result in play; no gameplay rules or publication status changed.

12 November: the owner reported the full software-WebGL browser suite taking
minutes and a controls test failing on GitHub Actions. CI and Pages now run the
production startup/refresh browser smoke test instead; the full suite remains a
local check. The smoke test passed locally at both `/` and `/citadel/` with
software WebGL (23.4s and 22.4s respectively); `vp check` and 284 unit tests
passed. The revised workflow still needs a GitHub run and public verification.

- [ ] Owner enables Pages for `idrise/citadel`: Settings → Pages → Build and deployment → Source: **GitHub Actions**. The existing workflow supplies the build; no generated starter workflow is needed.
- [ ] Confirm repository Actions policy permits the workflow's `actions/*` and `voidzero-dev/setup-vp` actions, and `main` remains the default branch. If configured, the `github-pages` environment must permit `main` deployments.
- [ ] User explicitly authorises the first push. Local commits and this setup checklist do not authorise pushing or manually running a deployment.
- [ ] After that push, confirm **CI** and **Publish GitHub Pages** succeed, then record the deployment's actual URL and commit.
- [ ] Verify a freshly opened public URL: assets/audio load, 2/4/6-player selection, Start, captured controls, complete win/loss flow, readable results, Pause settings and rematch. Expected default URL: `https://idrise.github.io/citadel/`; not yet verified live.
- [x] Record the user's M07/M08 local-build approval separately from deployment success; received 11 November 2026.
- [ ] Record external desktop feedback when available. M06 pacing study and M09 touch remain unstarted.

The user rejected the abrupt DOM landing/result panels and requested a procedural
Citadel title over the arena, +/− selection for 2–6 players, Start, and neon
fireworks for a human victory. Their explicit follow-up retains advanced settings
in Pause. Replace visible title/results with scene geometry; keep React only for
the requested pause settings and invisible accessibility/status composition.
Every rival capsule needs a reliable break cue, balls must show their last
striker's colour, and the default human colour changes from arena cyan to coral.

- [x] Identify and separate rival capsule breaks from the shared wall-ricochet throttle; protect outcomes in dense sound batches.
- [x] Deliver procedural 3D title, bounded count controls, Start and smooth scene-based win/loss/rematch flow.
- [x] Add pooled neon-shader victory fireworks while keeping the arena/camera alive after simulation ends; respect pause/reduced effects.
- [x] Colour balls/trails by the same read-only last-striker observer as scoring; distinguish the human from arena cyan.
- [x] Validate real wins, all-layout start/rematch/controls, exported results and native sound; provide current screenshots and gameplay evidence.

**Current evidence:** `docs/SCENE_PRESENTATION_REVIEW.md`; latest checks are recorded above, with High/Low victory screenshots in `docs/reviews/m08/anchored-menu/`. A native, unedited 35.96s two-player Standard human win exports zero collision caps; 2/4/6 titles, owned balls, fireworks and a movie are recorded. Eight live feedback auditions include neutral enemy breaks; native six-seat High sampling measures 16.7ms median/p95 on M2 Pro. Checkpoints: `551f559` reliable breach cues, `643f704` scene UI/ownership, `6727aac` victory coda/native controls, `2318be7` fixed camera-relative menus and darker title, `df309ef` readable win/loss backgrounds. Pause settings, reduced mode, scoring and physics goldens remain intact. No push, deployment or `gh`; preserve the separate AGENTS edit. Stop for review.

The preceding M07/M08 checklist and evidence below remain the baseline. These
amendments do not authorise M06 pacing changes, M09, publishing, pushing or `gh`.

- [x] Audit M07 against delivered effects/audio; complete effects quality presets and useful event sounds without changing pacing.
- [x] Correct wall-edge aliasing through the actual post-processing path; inspect matched 2/4/6 renders and reduced effects.
- [x] Give successful human attacks positive harmonic/cheer feedback distinct from own damage, using read-only event attribution.
- [x] Polish minimal Play/setup/help/build menus, preserving pure fullscreen gameplay, captured input and restart/rematch.
- [x] Add local-only statistics export and resilient persisted solo preferences.
- [x] Revalidate Pages workflow/project path against `idrise/citadel`, without push or `gh`. Pages was disabled at the last repository check; its setting has not been refreshed during this plan checkpoint. No public deployment has been verified.
- [x] Complete local tests, fresh six-seat round/rematch, screenshots/audio evidence and `docs/PLAYTEST.md`; distinguish scripted evidence from tester feedback.
- [x] Receive the user's visual/audio/fun approval of M07 and the local M08 build, 11 November 2026.
- [ ] Collect optional external desktop playtests; none claimed so far.
- [ ] Verify the actual public build after publishing is enabled and authorised. No deployment performed in this task.

- **Evidence:** `docs/M07_REVIEW.md`, `docs/M08_REVIEW.md`, `docs/PLAYTEST.md`. Vite+ checks, 258 unit tests in 44 files, Pages build and all 25 native Chromium production checks pass. Three focused software-WebGL checks pass across initial/rerun checks after correcting the quality smoke test's render budget. Fresh six-seat scripted round: 67.69s, human survival 57.58s, zero collision caps; exported JSON reconciles totals. No human timing/retention claim.
- **Presentation:** Screen-linear, derivative-antialiased edges plus multisampled HDR bloom targets; Low/Medium/High budgets, pooled impact/outcome cues and original FM event sounds. Matched 2/4/6 frames and an eight-ball presentation fixture; ten-second native High opening sample on M2 Pro: 16.7ms median / 16.8ms p95. Runtime remains procedural.
- **Checkpoints:** `f729bd1` score attribution and positive FM gestures/cheers; `0c84d6b` M07 rendering/effects/audio lifecycle; `c916b98` M08 menus/export/preferences. Review evidence is a separate local checkpoint.
- **Latest review amendments:** User reported unrotated cuboid caps, inaudible own damage and a negative-sounding enemy breach with no recognisable cheer. `7e425f2` aligns corner posts with the live corner bisector and fits their rotated footprint. `a5a9f96` gives own damage the falling vowel/stronger impact, and scoring an opening/rising vocal stack, claps and whistle. Separate voice pools and brief score ducking keep those responses distinct. `docs/M07_CORRECTIONS.md` supersedes the previous auditions with live native and full-mix evidence. 272 unit tests, five focused production browser checks and the Pages build pass; gameplay/physics goldens unchanged. M07/M08 remain Awaiting review.
- **Limits:** M06 comparison unstarted; no external testers, Safari/mobile, full software-WebGL suite, public build, push or `gh`. Existing large initial bundle and nonfatal Three.js/Tone advisories documented. Preserve the separate AGENTS edit. Stop at REVIEW REQUIRED — M07 / M08; do not start M09.

### Music detour — Accepted for now

- **Authorisation/latest direction:** User requested stronger experience-to-music coupling, researched layering methods, beat/sub-beat-aligned bat sounds and an FM audience when a ball physically damages a piece. Further steering requests harmonies/instruments as balls increase and a **muted hats → snare → driving kick** opening. This replaces the previous immediate-kick/melody opening. The 90s DJ-style journey to a drop remains the structural direction.
- **Delivered checklist:**
  - [x] Quiet staged intro at 136 BPM; kick around 7s, melodic space/build and first drop around 28s.
  - [x] Ball-driven layers on bar boundaries: 2 harmony/organ, 3 arpeggio/acid, 4 FM brass. Bounded families for 5–8 balls; chord-aware voicings and interlocking rhythms.
  - [x] Per-player phrases and streak-driven percussion/responses/fills; damaged defender's performance parts reset.
  - [x] Audio-grid bat notes (32nds, 5–60ms), eighth-note answers/arrival cues, and a pooled FM/formant crowd on authoritative piece hits. Dense breaches coalesce; final cheer can finish after results without delaying victory.
  - [x] Preserve audio-clock bloom/grid waves, mute/volume, reduced mode, pause/focus/teardown and graceful failure handling.
  - [x] Research notes, isolated crowd, one-to-four-ball comparison, real-game audio/video, 193 unit tests, 15 native Chromium checks and Pages build evidence.
- **Defaults/evidence:** `docs/MUSIC_REVIEW.md`; `fbc2499` contains this revision. Music on at 45%, Beat lighting on unless reduced mode suppresses it. Current auditions live under `docs/reviews/music/interactive/`; these are review exports, never game assets. Default ball interval remains 15s.
- **Permanent boundary:** Music observes events only. Musical quantisation delays sounds, never collisions, rules, inputs, health, spawning or RNG. No music-driven camera motion. User accepted the detour for now and requested M05; full M06/M07 remain unstarted.

### Progress / approval ledger

20 November title-demo commit approval: the owner approved the live bot title
screen and smooth handoff, then explicitly requested a local commit. This
supersedes the earlier no-commit instruction for this work. Include the feature,
transition fixes, tests, rendered evidence and review documentation together;
no push, deployment or milestone advancement is authorised.

20 November title handoff continuity follow-up: the owner reported a Start flick
and requested upward ball exits, smooth bat recentering and a wider transition
audit. Start now blends the visible actors/tint over 0.65 seconds, while outgoing
balls rise out of view with their existing colours, spin and trails. Same-outline
resets retain standing posts; real outline changes and interrupted morphs preserve
the existing mechanical sequence. Reset/victory ball exits, incoming ball/halo
reveals, capsule tint and fireworks decay are also continuous. Round timing,
physics, seeded openings and progress remain independent of presentation.
See `docs/TITLE_HANDOFF_REVIEW.md` for audit details, 2/4/6-seat and phone-sized
captures and video. Validation: 751 unit tests / 128 files, format/lint/types,
production build and 15 native-GPU browser checks pass, including real elimination
Back/Retry and a real win/rematch; existing bundle advisory
and physical iPhone/Safari limits remain. Still an uncommitted experiment, with
no milestone approval or advance, push or deployment.

20 November live title-screen experiment: the owner requested a playing bot
match behind the title with immortal capsules and explicitly prohibited commits.
An isolated demo uses the real bots and shield rebounds, with steady protection
on all fortresses, up to three balls and no pickups. Normal Start uses the
untouched opening state and clears demo presentation events. Settings and
hidden/unfocused windows suspend the demo; saved progress and actual round stats
do not advance. See `docs/TITLE_DEMO_REVIEW.md` for local review, desktop 2/4/6-seat
and phone-sized captures, video, tuning and validation. This is an uncommitted
experiment awaiting owner feedback, not milestone approval or advancement.
Validation: 741 unit tests / 127 files, format/lint/types, production build and
seven native-GPU browser checks pass. The existing bundle advisory remains.
Software rendering passes the three new demo checks but exceeds the four older
preview tests' 30-second limits; the native rerun passes all four. Apple M2 Pro
Metal renders and a 26-second clip are in `docs/reviews/title-demo/`. Local demo:
`http://127.0.0.1:5188/`. Physical phone/Safari behaviour remains unverified.

20 November app artwork and working-agreement amendment: the owner requested
commit permission before committing so visual tweaks can remain uncommitted.
`AGENTS.md`, the active plan contract and README now require explicit commit
authorisation, separate from milestone approval or continuation. The supplied
512-pixel artwork now supplies the favicon, Apple Home Screen icon and manifest
icons. Landscape exports preserve the CITADEL title and START button for itch.io,
Reddit/Devvit and Facebook placements; provenance, verified dimensions
and unverified Meta game dashboard requirements are in `docs/APP_ARTWORK.md`.
The separate `pnpm build:itch` output uses relative paths for nested HTML5 hosting.
This amendment does not approve or advance a milestone. Changes remain
uncommitted; no push, publication, SDK integration or platform submission.
Validation: `pnpm check`, 733 unit tests, root/Pages/itch builds and eight focused
browser checks pass, including nested itch startup/refresh. The existing bundle
advisory remains. Artwork was rendered and inspected; ZIP integrity passes.
Local review is available at `http://127.0.0.1:5186/`. Physical iPhone installation
and live platform upload/review remain unverified.

20 November artwork sharpness follow-up: the owner reported blurry smaller
exports. Regenerated all downsized covers, splashes, Apple/manifest icons and
16/32/48-pixel favicon frames directly from their respective masters using
LanczosSharp with a final unsharp mask. The source artwork, crops, title and
START button are preserved. Native-size before/after evidence is in
`docs/artwork/downscale-comparison.png`; the regeneration settings are in
`docs/APP_ARTWORK.md`. Changes remain uncommitted.
Validation: 15 asset tests and `pnpm check` pass; production and itch builds pass
with the existing bundle advisory. Refreshed `dist-itch.zip`; ZIP integrity and
`git diff --check` pass. Browser checks were not repeated for this pixel-only change.

20 November local commit authorisation: the owner explicitly requested committing
the reviewed app icons, platform artwork, sharp downscales, portable itch build,
tests, documentation and commit-permission working agreement. This authorises
the local checkpoint only; no push, publication or milestone approval is implied.

20 November itch.io CI publishing amendment: the owner requested Butler uploads
from CI and instructions for configuring credentials. `.github/workflows/itch.yml`
validates the portable itch build before uploading the exact tested artifact.
Configured default-branch pushes and intentional default-branch manual runs
publish to `ITCH_IO_TARGET`, using the `BUTLER_API_KEY` Actions secret and an
optional `ITCH_IO_CHANNEL` (default `html5`). PRs cannot publish. Uploads remain
disabled until the target variable is configured. `docs/ITCH_PUBLISHING.md`
documents the wharf key, repository settings and itch.io's required one-time
playable-in-browser flag. The upload helper has local stub-based unit coverage.
The owner subsequently authorised committing this workflow, helper, tests and
setup documentation. No push, remote workflow, credential setup or itch.io
upload was performed. Existing
milestone reviews and physical-device checks remain open.
Validation: `vp check`, 764 unit tests across 129 files (including 13 upload-helper
tests), production-mode itch build, shell/YAML syntax and `git diff --check` pass.
All five focused Chromium checks pass beneath `/uploads/citadel/`, using the
existing document-local input fixtures. The first browser attempt could not bind
the sandboxed preview port; the permitted rerun passed. The existing bundle-size
advisory remains. The actual GitHub Actions run, Butler authentication/upload and
live itch.io embed remain unverified pending owner configuration and publication.

20 November iOS Home Screen selection-menu correction: the owner reports that
tapping to serve opened Copy / Look Up / Translate / Share in the installed app.
The canvas blocked scrolling but lacked native selection/callout protection.
Game surfaces now disable text selection and WebKit touch callouts. The touch
adapter cancels native touchstart, contextmenu and selectstart actions only on
the active canvas, preserving separate button and range-slider interaction.
Three new unit regressions failed before the fix and pass after it; all 767 unit
tests pass. A mobile browser regression covers serving, dragging, selection
guards and Settings, and is included in CI, Pages and itch publishing checks.
See `docs/IOS_TOUCH_REVIEW.md` for evidence, check results and device retest steps.
No simulation changes; M09 remains awaiting review. The owner subsequently
authorised committing and pushing this correction to `main`, which triggers the
configured Pages and itch.io publishing workflows. Workflow success and the
physical-device retest must be verified separately.
Validation: `vp check`, Pages/itch builds, YAML syntax and `git diff --check` pass.
Software Chromium passes the new regression and touch Settings check; the older
desktop Settings check exceeds its 30-second limit. The native-GPU rerun passes
all three checks. Desktop WebKit also passes the new mobile-viewport regression,
including its WebKit-only callout style. Rendered evidence was inspected in both
engines. The existing bundle advisory remains. Local demo:
`http://127.0.0.1:5189/citadel/`. Physical iOS Home Screen behaviour still requires
the owner's retest after an authorised deployment.

20 November teaser-media request: the owner requested a title push-in, curved
shots, two-player and sixteen-player gameplay with one continuous soundtrack,
retaining gameplay effects, plus three promotional screenshots. Delivered
`artifacts/citadel-teaser/citadel-teaser-1080p60.mp4` (38.82s / 1080p60) and three
2560×1440 PNGs. The edit uses the actual renderer and physics: seeded all-bot
levels 30 (two players) and 63 (sixteen), plus staged swipe-serve opening poses
with normal curve physics. Both crowded clips retain all sixteen defenders.
The original score is rendered once across the edit; the game's original effects
are synthesised from recorded event/steering timestamps, including swishes.
No Settings panels appear. Cinematic crops and action tracking are confined to
capture tooling. Production game code, preferences and progress are unchanged.
Frame-count/duration/codec checks and complete decoding pass; stills and sampled
video frames were inspected. All 770 unit tests, format/lint/types and crop/
timeline checks pass. Media and reproduction notes are in the artifact folder.
This is an uncommitted media deliverable, not milestone approval or permission
to upload, publish, push or begin a later milestone.

20 November teaser correction: the owner reported badly detuned music in the
video and rejected the added bottom caption. The separate soundtrack render had
followed a 48 kHz effects render with a 44.1 kHz score render; Tone's cached
PeriodicWave objects produced a second lead voice about 1.47 semitones flat.
An actual-synth browser regression reproduces the mixed-rate failure and passes
with uniform 48 kHz rendering; the corrected full score also passes its pitch
probe. The normal game event conductor now schedules the retained sound effects
against the video's continuous music clock. The score remains a separate,
uninterrupted stem, and the added CLICK PLAY lettering is removed. No production
game audio or simulation rules changed. Revised export and validation are in
`artifacts/citadel-teaser/`; changes remain uncommitted and unpublished.
Validation: all 773 unit tests / 131 files, `vp check`, uniform-rate stem checks,
the actual-browser pitch regression, full exported-score pitch probe, and all
2,329 decoded video frames pass. The revised closing shot was inspected and has
no added caption. The failed first export is kept outside the delivery folder;
the corrected movie is `citadel-teaser-v2-1080p60.mp4`.

20 November teaser revision: the owner requested a successful curved hit,
level-100 pressure, authentic bloom and elimination-driven board transitions,
suggesting one starting capsule for the transition shot. The final
`artifacts/citadel-teaser/citadel-teaser-v4-1080p60.mp4` replaces the earlier
exports. Seeded bot play now supplies the actual curved capsule break, active
two/sixteen-player clips, regular level-100 sixteen-ball pressure and a separate
one-capsule level-100 fixture showing five eliminations, with board morphs active
in 197 of its 212 frames. The health override affects capture only. Removed the
earlier staged serve poses. Native Retina pixel ratio and the original score's
kick/pad lighting envelopes restore the game's bloom without shader changes;
matched rendered evidence is in the artifact review folder. Dynamic loudness
normalisation caused the clap-like intro by disproportionately boosting its
quiet hats; fixed gain and a limiter without automatic makeup preserve the
original balance (final/source intro difference 0.42 dB). Continuous music and
game effects remain separate, uniformly 48 kHz; no added captions or Settings
panels appear. Updated all three screenshots and reproduction notes.
Validation: 782 unit tests / 134 files, `vp check`, `vp build`, actual-synth and
exported-score pitch probes, audio balance assertions and full final-video
decoding pass. Inspected final frames, board morphs, screenshots and matched
native/capture rendering. Browser capture reports no errors or collision caps.
The existing large-chunk build advisory remains. Offline frame capture is not
device performance evidence. Changes remain uncommitted and unpublished;
milestone status and production gameplay are unchanged.

20 November media checkpoint: the owner authorised committing the teaser work
and incrementing the patch version from 1.0.0 to 1.0.1. Release-label unit/browser
expectations follow the new version. The prior audit compared all 299 tracked
game files and nine build/CI inputs against `f9e239d` byte for byte, finding no
game changes from media production. The capture modules are absent from the
game's import graph and use isolated browser sessions. Existing media retains
its original 1.0.0 capture; the patch bump changes the game's version label only.
This authorises a local commit, with no push or manual deployment.
Validation: `vp check`, all 782 unit tests, Pages and itch production builds,
and two native-Chromium release-label checks at desktop/phone viewport sizes
pass for 1.0.1. Existing large-chunk advisories remain. The browser checks use
the installed preview executable directly because the pnpm wrapper attempted
an unnecessary dependency install; no dependency or lockfile changes were made.

20 November rounded-wall rally correction: the owner reported balls trapped
between walls and requested spin after more than four wall bounces, increasing
on further bounces. Added per-ball wall history, cleared by bat returns and
serves. The first four wall responses remain exact; later wall contacts add a
growing, bounded spin nudge through the existing wall grip and flight decay.
Speed and shot credit are preserved, with no new RNG. Pickups/shields do not
count as walls, and bot forecasts share the new response. The reproduction
previously made 21 banks with no defence contact in 20 seconds; it now reaches
a bat at 6.85 seconds after three nudges. Unit regressions initially failed on
the old response and now cover threshold, growth, resets, bounds, shared/isolated
solvers, immutable deterministic state and forecasts. Historical impact logs
remain identical until each ball's fifth wall contact; reviewed new digests
cover intentionally changed later paths. Current gameplay can change the old
seeded teaser outcomes; delivered media is unchanged and points to its exact
historical commit. Rendered desktop/phone
evidence and the local comparison are in `docs/WALL_ESCAPE_REVIEW.md`.
The media/version checkpoint is committed as `e8849c4`; this new gameplay fix
remains uncommitted for owner review. No push or deployment is authorised.
Final validation: 794 unit tests / 135 files, format/lint/types, Pages and itch
builds, six native-Chromium serving/version checks and the desktop/phone rendered
comparison pass. Existing large-chunk advisories remain; physical-device
performance is not established by viewport emulation.

20 November CI test-scope correction: the owner reported failed and slow teaser
tests in CI and requested only useful, fast release checks. Deleted the five
teaser/export test files, including assertions about exact chosen-clip outcomes.
The default suite now collects game tests and an explicit list of relevant
gameplay/build/publishing tool tests. New media/review tests cannot join CI
implicitly through a broad tooling glob. Long title-demo, diagnostic and dense
gameplay stress runs are tagged `soak`, excluded by default and runnable manually
with `vp test run --tagsFilter=soak`. CI caps unit-test workers at two; all three
workflows use the same fast selection and retain their short browser smoke
gates. Capture-time validation stays in the manually invoked media exporters.
The default five-second unit timeout is unchanged. This is a test/configuration
correction; the pending rounded-wall gameplay fix remains separate and
uncommitted. No commit, push or deployment is authorised by this request.
Validation: the exact CI-mode selection (`CI=true vp test run`) passes 771 tests
in the working tree, with eight soak cases excluded and no media tests collected.
The slowest individual test was about one second locally. An isolated snapshot
of committed `e8849c4` plus only this CI/test-scope correction also passes all
759 applicable tests, independent of the pending wall-bounce fix. The manual
soak command was verified with the four title-demo cases. `vp check`, workflow
YAML parsing, Pages/itch builds and `git diff --check` pass. Existing bundle-size
advisories remain. No remote workflow was triggered.

20 November publication authorisation: the owner explicitly requested committing
and pushing the pending wall-rally fix and CI test-scope correction. Prepare
focused CI and gameplay commits, then push `main`; the configured CI, Pages and
itch workflows may run from that push. Their remote outcomes still require
separate verification. M09 review status and later milestone gates are unchanged.

20 November Reddit deployment target: the owner requested a new build that can
be uploaded using Reddit's SDK. Added pinned Devvit Web/CLI 0.15.4 dependencies,
`devvit.json`, separate Reddit client/CommonJS server outputs, a lightweight
inline launch page using the real SDK expanded-mode effect, direct gameplay
entries, and a moderator-only create-post endpoint. The app slug remains the
documented placeholder `citadel-game` pending owner account details. The SDK's
current configuration parser validates the project. A dedicated embedded mouse
adapter avoids pointer lock, while touch Start/Resume avoids native fullscreen;
regular web/itch controls and gameplay modules retain their behavior. Browser
and server TypeScript conditions are separated. The existing art supplies the
launch view and a 1024px marketing icon compressed below 500 KB. Reddit's SDK
requires Redis permission for menu actions; external HTTP is disabled. Existing
browser-local progress is retained with the documented reset-on-app-update
limitation; cross-version/account persistence is not implemented. CI builds
the SDK outputs without uploading and keeps fast test selection. Setup, login,
private upload, playtest and review steps are in `docs/REDDIT_DEPLOYMENT.md`.
This request authorises preparing the target, not registering an app, publishing
a post, uploading, committing, pushing or starting later plan milestones.
The owner confirmed they do not yet have a Devvit app or test subreddit; the
guide therefore includes first-time registration and moderator playtest setup.
Validation: 781 fast unit tests (eight opt-in soak cases excluded), format/lint/
types, separate backend type checking, Pages/itch/Reddit builds, SDK static config
validation, three native and three software Reddit sandbox checks, and six
regular-build browser serving/version checks pass. The initial software run of
the full animated intro exceeded its budget; software smoke now limits itself
to Low-quality start/input/pause, while native review verifies High-quality
playing frames. Frozen offline installation passes. The server is self-contained
CommonJS with only Node built-ins, and the normal web bundle excludes Reddit's
SDK runtime. Launcher/desktop/phone screenshots were inspected and are in
`docs/reviews/reddit/`. Existing chunk-size warnings remain; authenticated Reddit
Playtest and physical-device validation are still pending. No simulation/audio
modules changed, no API keys were created, and the target remains uncommitted.

22 November documentation cleanup: the owner requested player-facing README
copy for the Reddit listing, contributor instructions in CONTRIBUTING.md and
removal of the large docs folder. README now introduces the actual solo game,
100-level challenge, curves/banks, changing arena and controls. CONTRIBUTING
retains setup, fast/opt-in checks, module ownership and Pages/itch/Devvit setup.
DOCS condenses current gameplay, tuning, presentation/audio, artwork provenance,
performance limits and remaining review gates, including the authored two-player
opening. Removed the former 649 MB report/capture folder. Four exact reviewed
physics JSON fixtures were preserved under tooling/fixtures/physics/; replay
checks and historical comparison generators now read them there. Manual review
tools write to ignored artifacts/reviews/ rather than recreating docs. TODO and
current plan instructions link to the root summaries; historical work records
retain their former evidence paths, explicitly marked as historical above.
Production game, artwork and delivered teaser assets are unchanged by this
cleanup. Existing uncommitted Reddit integration is preserved. This request does
not authorise commit, push, upload or later milestone work.
Validation: 781 fast unit tests pass across 132 files, with eight opt-in soak
cases excluded. Vite+ format/lint/TypeScript checks, backend type checking and
web/itch/Reddit client/server builds pass. Both historical replay generators run
successfully with the relocated fixtures and zero collision caps. Local Markdown
links resolve and no active tooling refers to the removed folder. Existing
large-chunk build advisories remain. Browser checks were not repeated for this
documentation/path-only cleanup. Initial package-wrapper checks were blocked by
missing local dependencies and an ignored dependency build script; after restoring
packages, validation used the repository's local Vite+ executables.

22 November Reddit upload and publication authorisation: the owner explicitly
requested committing and pushing the prepared Reddit integration and documentation
cleanup, then checking for an uploaded Reddit build. CI now uploads a private
Devvit version only after validation succeeds on the default branch. The separate
upload job serialises uploads, supplies DEVVIT_AUTH_TOKEN only to the upload step,
checks authentication before building/uploading, and never submits public review.
The contributor guide records the complete-token-file GitHub secret command.
Four fast shell-gate tests cover missing credentials, auth failure, successful
command ordering without token output, and upload failure propagation. The unit
allowlist includes that focused test. Dependency lifecycle decisions are explicit
for protobufjs/esbuild; local package caches are ignored. This authorises the
requested commits, default-branch push and resulting configured deployments; it
does not approve M09, later milestones or public Reddit review submission.
Validation: 785 fast unit tests pass across 133 files, with eight soak cases
excluded. Vite+ format/lint/TypeScript checks, workflow YAML and upload-gate
validation, shell syntax, production web build and Reddit client/server build
all pass. The four upload tests use a local CLI stand-in and never contact Reddit.
The earlier cleanup checks also passed the itch build and replay generators.
Existing bundle-size advisories remain. Remote push/upload verification follows
the requested commits; no authenticated Reddit upload is claimed yet.

22 November Reddit mouse and simulator feedback (cursor/pause experiment rejected
and reverted below): the owner reports that the
Mobile/Desktop/Fullscreen dropdown does nothing and the free mouse distracts
from play. Those size controls match Reddit's documented UI Simulator; the game
has no such dropdown and already resizes through ResizeObserver. Reddit's open
upstream pointer-lock issue documents the missing host sandbox permission; the
app cannot grant itself that permission. The in-app browser control tool is not
available in this session, so the actual authenticated Reddit dropdown has not
been inspected. Improved the existing Reddit-only fallback by hiding the cursor
while active, restoring it on pause/disposal, and pausing/clearing input once if
the mouse exits the canvas. Touch/pen exits do not trigger desktop pause. This
does not claim true capture or a fix to Reddit's host UI. Added focused unit
coverage and browser assertions for cursor lifecycle plus mobile/desktop/full
viewport changes without remounting the canvas. Regular web/itch controls,
simulation, sound and milestone gates are unchanged. No commit/push is authorised
by this feedback; leave changes for review.
Validation: 788 fast unit tests pass across 133 files (eight soak cases excluded),
including ten embedded-input cases. Vite+ format/lint/TypeScript checks and Reddit
client/server build pass. Three native Chromium SDK browser checks pass, covering
launcher expansion, desktop/touch start/steer/pause, cursor lifecycle and actual
390x844 / 1000x700 / 1280x900 viewport changes with the original canvas retained.
Native API guards remain untouched: no automated pointer lock/fullscreen occurs.
Inspected rendered portrait and desktop frames; the initial resize capture was
taken before redraw, so capture now waits for fresh frames after buffer clearing.
Evidence is in ignored artifacts/reviews/reddit-input/. Review the local build at
http://127.0.0.1:5196/reddit-game.html. Existing chunk-size advisories remain. No
physical-device or authenticated Reddit host-dropdown verification is claimed;
this local correction has not been committed, pushed or uploaded.

22 November cursor/pause rollback: the owner reports that hiding the free cursor
and pausing on canvas exit makes the Settings panel seem to appear randomly.
That workaround was wrong for an uncaptured mouse. Restored the Reddit input
adapter exactly to the committed behavior: the cursor remains visible and a
pointer exit does not open Pause/Settings or clear gameplay input. Removed the
rejected behavior from current contributor/project notes. Retained independent
viewport-resize browser coverage and added regression checks for visible cursor,
no pause on pointer exit and preserved queued controls. Real focus loss and the
normal Escape/P pause controls are unchanged. The earlier experimental capture
notes are historical and do not describe the restored implementation. No commit,
push or Reddit upload is authorised by this correction.
Validation: eight focused embedded-input unit cases and all three native Chromium
Reddit sandbox browser checks pass, including computed visible-cursor assertions
during play and pause. Vite+ format/lint/TypeScript checks, Reddit client/server
build and git diff --check pass. The production embedded adapter is byte-for-byte
identical to HEAD; only regression/resize tests and this work record remain
uncommitted. The local preview at http://127.0.0.1:5196/reddit-game.html serves the
rebuilt rollback after refresh. Existing bundle-size advisories remain; no live
Reddit capture/host-dropdown fix is claimed and no changes were pushed.

22 November platform metrics: the owner requested Devvit Journeys through signals
without spreading provider calls through gameplay, with no metrics on the normal
citadel.davidjelliott.com deployment. They confirmed itch should rely on built-in
page analytics with no custom tracking, and requested wins/losses and level number.
Added typed session notifications at the existing GamePanel boundary and a shared
mount composition. Web/itch receive inert signals; the Reddit entry alone connects
a read-only attempt observer and its SDK adapter when a host context exists. Each
normal attempt starts explicitly and ends once on win, human elimination or
abandonment. Outcomes retain the attempted level and score (human-attributed rival
capsules), with win/loss separate from quitting. Title demo, debug play and continued
bot spectating are excluded. Resume is tracked, without labelling passive focus-loss
pauses as clicks. Calls are serialised, time-bounded and capped; failures cannot
interrupt a match or silently auto-start a journey after a denied start.
Mounted the official SDK router in a Reddit-only Express composition and enabled
Journeys permission. The analytics SDK is pinned to 0.15.4 like the existing SDK.
The root contributor guide records the map and Reddit approval/allowlist requirement.
No review request, telemetry submission, upload, commit, push or milestone advance
is authorised by this implementation. Preserve the separate pending mouse-regression
and viewport tests, plus user-authored settings edits.
Validation: 803 fast unit tests pass across 137 files (eight soak cases excluded),
including 17 focused signal/observer/SDK adapter/server tests. Vite+ formatting,
lint and TypeScript pass, including the separate backend check. Web, itch and
Reddit client/CommonJS server builds pass with existing chunk-size advisories.
The pinned SDK validates Journeys permission, and the server bundle requires only
Node built-ins. Audited built JS: neither web nor itch includes telemetry endpoints,
receipt names or journey event labels; Reddit does. Four native Chromium Reddit
checks pass, including the actual SDK client against intercepted local endpoints:
once-only readiness, explicit start, abandoned end, distinct retry and whitelisted
level metadata. No real metrics are submitted by those tests. The initial normal
web smoke run used the browser configuration's /citadel/ default against a root
build and failed; the matched-root rerun passes all four normal web/iOS smoke
checks. Existing user-authored
mouse sensitivity remains intact. No live Reddit acceptance or approval is claimed,
and this work remains uncommitted/unpushed.

23 November commit review: the owner explicitly authorised committing the current
changes that are of value. Reviewed and retained the isolated Reddit Journeys
integration, provider-free shared signals, no-op web/itch defaults, SDK server
router, docs and the cursor/viewport regressions. The rejected cursor-hiding and
pause-on-exit implementation is absent. Leave the separate user-authored default
mouse-sensitivity adjustment (1 to 1.3) untouched and outside this commit.
Fresh checks pass: 803 fast tests across 137 files (eight opt-in soaks skipped),
Vite+ format/lint/types, all web/itch/Reddit client/server builds, four native Reddit
browser cases and four root web/iOS smoke cases. Built web/itch JavaScript excludes
Journeys endpoints and event labels; the Reddit bundle includes the adapter.
Existing large-chunk advisories remain. Prior SDK schema and CommonJS dependency
audits remain applicable. Tests use intercepted telemetry endpoints; no live data
collection is claimed. This request authorises a local commit, not push, deployment
or a Reddit review submission. Existing milestone approval gates remain unchanged.

23 November production post-menu diagnosis: the owner received “Something went
wrong” when creating a post in r/citadel_game. Read-only Devvit logs identify the
installed 0.0.2 raw Node server's missing Content-Length header; Reddit's menu
bridge requires a positive explicit length for a nonempty response. Authenticated
read-only listing confirms both clicks actually created CITADEL posts (1y3uk7y
and 1y3ukbz); no posts were created or deleted by this investigation. The subreddit
still runs 0.0.2 while the latest uploaded private version is 0.0.3. The current
Express response path already sets the required header. Added a regression that
checks exact UTF-8 byte lengths on successful menu/analytics responses, unknown
routes, wrong methods and post-creation failures. Five focused backend tests and
Vite+ format/lint/types pass. Updating the installed app to 0.0.3 is the next step;
this investigation does not authorise manually deploying, committing or deleting
either duplicate post. No gameplay or production server code was changed.

17 November debug-key capture follow-up: the owner requests quick +/− level stepping
without Settings opening. A document-local browser reproduction rejected an immediate
pointer re-capture and showed the previous code opening Resume/Settings. Debug resets
now reuse the input adapters and active capture, clear held controls, and rebase to the
new fortress, including when a smaller roster clamps the human seat. Pending/active
capture requests are idempotent. Ordinary resets release capture intentionally; real
unexpected capture loss still pauses. Browser coverage verifies repeated forward/back
steps make only one capture request and leave saved progress unchanged.
Authored-roster tests now use configuration rather than fixing the first level at six;
the owner's concurrent level 1–3 overrides are preserved outside these commits.
Implementation checkpoints: `28d58f5` (elite bots), `b2488ce` (debug capture).
Final checks: all 637 unit tests / 115 files, lint/types/format, root/Pages builds,
33 root browser integration checks and 13 final Pages checks pass. Existing chunk-size
advice and physical-device limits remain. The live review stays at
`http://127.0.0.1:5179/`; see `docs/ELITE_BOTS_REVIEW.md` for evidence. M09 awaits review.

17 November elite-bot fairness amendment: the owner reported level 100 felt
impossible because bots could aim them out within seconds, and requested a hard
but fallible ceiling. Levels 1–60 retain their tuning; the 80/100 bot anchors now
ramp toward finite reactions, nonzero jitter/aim error, a shorter forecast and
4.8 rad/s maximum movement. Level 100 reacts in 110–190ms and has a 0.45-rad
catch-error range. Human pointer/touch movement remains 16 rad/s. Full tactics,
34-unit/s initial ball speed, sixteen-ball cap, bat sizes and arena itinerary remain.
Seeded collision trials now include real goals against the strongest defenders;
a legal, fallible bot proxy wins the authored twelve-player finale at seed 20.
This is a possibility regression, not proof of human balance or a pacing study.
See `docs/ELITE_BOTS_REVIEW.md` for measurements, checks and rendered evidence.
M09 still awaits owner review; M06 pacing and physical-device validation remain open.

17 November won-level Best / Reset progress amendment: the owner clarified that Best
means the highest level actually won, superseding the earlier reached/unlocked-level
rule. The initial display-only subtraction is completed in the progression model:
Best starts at zero and changes only on a real win, including skipped promotions and
level 100. Starting a challenge, losing, demotion and debug navigation cannot raise it.
Version 4 saves preserve explicit won peaks after results leave the recent window.
Older reached-level version 3 saves rebuild Best from their retained winning results;
wins older than that bounded history cannot be recovered reliably. Current level,
results and existing settings are retained during migration.
Settings now includes Reset progress: it clears the level, Best, results, loss streak
and demotion, exits debug mode, abandons the active attempt and returns to the level-1
title. Sound/control/guide preferences remain unchanged. Short screens use slider
columns and two button rows so all controls remain reachable. See
`docs/PROGRESS_RESET_REVIEW.md` for checks, rendered evidence and remaining limits.
All 627 unit tests / 114 files, lint/types/format, root/Pages builds, 16 selected
root browser scenarios and five Pages checks pass. Reviewed Settings/reset frames
cover desktop, phone, short landscape and a 320px square. The live demo remains
`http://127.0.0.1:5179/`. Existing chunk-size advice and physical-device limits remain.
M09 still awaits owner review; no push or deployment is authorised.

18 November TODO follow-up (owner requested all remaining items): added persistent
three-token replay balances, a quiet scene count at top left, and a prominent
DEMOTED result heading on actual demotions. The owner's follow-up requests the
existing ROUND OVER heading style; this foreground lettering cannot be hidden
by arena geometry, including while surviving bots finish. Three failures spend the tokens; a further
failure at zero demotes one level and refills to three. Wins refill to three.
Version-five saves migrate older loss counters without dropping levels, best wins
or history. Tokens follow the player across roster changes; debug attempts and
abandoned rounds never spend them.

A screen-right brush previously produced a rightward curve. Swipe-to-spin is now
reversed for both launches and returns, with every-seat direction tests. Active
balls collide through relative swept circles on a shared tick clock with walls,
moving bats, pieces and pickups. Signed spin exchanges, ownership stays with the
last bat, and paced speeds are restored at tick boundaries. Overlap repair is
bounded and separate from real impacts; held balls remain excluded. No protection
window was added: that proposal was removed from the owner's TODO list.

Review, reproducible checks, rendered desktop/phone 2/4/6-seat evidence and measured
collision costs are in docs/REPLAY_TOKENS_COLLISIONS_REVIEW.md. The owner's early
level roster overrides remain local; only their duplicate level-3 key was removed
to permit validation. Local checkpoints: 3758ce9 (tokens/demotion), 5c2bbf3 (spin/collisions),
with rendered evidence in the linked review. Checks: all 660 unit
tests, formatting/lint/types, 37 native browser scenarios, root/Pages builds and
the software-WebGL Pages viewport/refresh smoke pass. Short matched sixteen-ball
measurements show simulation p95 0.3 to 0.4 ms per frame across desktop and
emulated phone/tablet, with display pacing near 60 Hz on this Mac. This extends M09 review work;
M09/M10 physical-device gates, M06 and M08 public verification stay open. No push,
deployment or remote workflow was performed. **REVIEW REQUIRED — M09.**

18 November remaining-TODO amendment (owner requested all four unchecked items):
Settings now reserves header/slider-lettering space, centres Level/Best and aligns
both footer rows to the same columns. Guide On/Off, its action and stored setting
are retired; old guide choices are ignored. Reproduced bat pass-throughs after a
same-tick ball-pair rebound and entering curved-face overlaps are fixed without
changing the 120Hz clock or bat geometry. A 100ms dropped frame matches twelve
ordinary ticks in stationary/moving-aim collision fixtures. Percussion gains rise
2–5dB, the lead falls 3dB and arpeggio falls 1dB; actual drop renders measure
roughly 3dB stronger percussion with clipping headroom. See
`docs/TODO_FOLLOWUP_REVIEW.md` for screenshots, before/after audio, gameplay,
checks and reproduction steps. The exact reported missed shots, physical Safari
and affected Windows hardware remain unverified. The owner's existing roster
overrides remain outside these local commits. Local checkpoints: `5a42330`
(collisions), `31c7c84` (Settings), `31a8166` (percussion). Validation: all 667 unit
tests, lint/types/format, 17 root native-browser checks, 12 Pages-path checks and
root/Pages builds pass; the existing chunk-size advisory remains. Nine rendered
Settings scenarios and ten offline music auditions report no page errors.
This extends M09 review; it does not approve M09, begin M10 or authorise publishing.

18 November effects-volume amendment (owner feedback): SFX were still too quiet
with the effects slider at maximum and music lowered. The effects bus now gets
+5dB (about 1.78x amplitude) and independent compression, while music retains its
existing gain/compressor. Elimination sources are trimmed by the same 5dB so the
already strong explosion keeps its level. Actual 20%-music/100%-SFX auditions
measure about 5dB stronger wall, bat, serve, damage and pickup cues with unchanged
music-only RMS. Muting remains silent; the captured sixteen-impact burst with
both sliders at maximum stays below the checked peak bound. One native compressor
is added; scheduling, contexts and voice counts are unchanged. See
`docs/EFFECTS_BALANCE_REVIEW.md` for before/after audio, checks and limits.
Validation: 669 unit tests, lint/types/format, root build and five native
production-browser music/Settings checks pass; the existing chunk-size advisory
remains. Fifteen before/after cases measure levels, mute and unclipped captured
peaks. M09 awaits review; no publishing or later milestone is authorised.

18 November bat-movement sound amendment (owner feedback): swish source gain is
now four times its previous value (+12dB), preserving its velocity curve,
silence at rest, stereo movement and existing effects routing. Five matched
before/after auditions check 1, 3.2 and 16rad/s movement, music and mute; maximum
isolated peak is 0.426 and mute stays silent. `vp check`, 671 unit tests, root
build and diff checks pass; the existing chunk-size advisory remains. Audio and
measurements are linked from `docs/EFFECTS_BALANCE_REVIEW.md`. The owner's roster
edit remains separate. M09 awaits review; no publishing is authorised.

18 November graphics-quality amendment (owner requested): Settings now exposes
persisted Low/Medium/High graphics steps. Low disables bloom, planar captures and
metallic environment reflections, caps pixel ratio at one and removes trails and
sparks; Medium adds bloom with smaller budgets; High restores full available
effects under existing mobile and accessibility limits. The extra slider fits by
reducing row spacing from 76px to 52px while retaining the header space and 24px
bottom inset. Native ranges and cached scene labels stay aligned. Quality changes
reuse the canvas and preserve simulation, progress, sound and input settings.
Matched six-seat static captures reduce desktop draw calls 633→179→165 and
emulated phone/tablet 345→179→165 (High→Medium→Low). These counts do not establish
an FPS gain on affected hardware. `docs/GRAPHICS_QUALITY_REVIEW.md` records rendered
2/4/6-seat comparisons, compact menus, checks and remaining limits. Checkpoint:
`78c16e6`. Validation: 675 unit tests, format/lint/types, root/Pages builds, ten
root and nine Pages-path native browser checks pass; the existing chunk-size
advisory remains. M09 and the
performance/device gates remain open; no push or deployment is authorised.

18 November elite-proxy CI correction (owner reported a brittle selected-seed
win assertion): the original test still passes on the available Mac; the CI
Linux result is not reproduced. Full-match proxy wins and losses remain in the
balance-report tool but are no longer fixed CI outcomes. Short replay tests now
check the shared proxy controller's speed cap, both steering signs, no overshoot,
finite inputs, repeatability and zero collision caps. Existing elite save/miss
and serve-error coverage is retained. Only tooling/tests/docs change; no gameplay,
bot tuning, seed substitution, retry, skip or timeout adjustment is made. See
`docs/ELITE_BOTS_REVIEW.md` for the updated test boundary and reproduction limit.
Validation: all nine focused tests, 677 total unit tests, format/lint/types, the
CI-path production build and diff checks pass locally; the existing bundle-size
advisory remains. Remote CI rerun remains pending; M09 awaits review and no push is authorised.

18 November container-protection amendment (owner explicitly renewed this request):
Every surviving seat now gets two seconds of bank invulnerability after a scored
container loss. The deadline starts at the actual swept impact; protected contacts
rebound and cannot chain-score within the tick. Protected bounces and collected
containers preserve the current deadline, striker and rally clock. Revenge serves
and final-piece elimination remain. A three-cycle owner-coloured pulse uses the
playing clock and shared bank materials, freezing on pause; reduced effects uses
a steady tint and Low graphics retains it without bloom. No meshes or render
passes are added. This supersedes the earlier removed-TODO proposal record.
See `docs/CONTAINER_PROTECTION_REVIEW.md` for 2/4/6 desktop/phone renders, a pulse
clip, edge-case tests and limits. Implementation checkpoint: `2bcf36e`.
Validation: 694 unit tests, format/lint/types,
root/Pages builds and nine native browser checks at each path pass; the existing
bundle-size advisory remains. Thirty-six timing/render samples have zero page
errors/collision caps. M09 awaits review; no push or deployment is authorised.

18 November release-version amendment: package metadata now identifies V1.0.0.
A small muted procedural label stays 18 CSS pixels inside the bottom-right safe-area
viewport on title, play, pause and result screens, at every graphics quality.
It reuses the foreground scene and keeps its text size on resize; screen readers
receive the same release version. Unit coverage checks placement, size and geometry
reuse at desktop, phone and short landscape sizes. Browser review evidence is in
`docs/reviews/m09/release-version/`. Validation: 695 unit tests with four workers,
format/lint/types, root production build and two native Chromium browser checks
pass. The unrestricted-worker run timed out in two simulation stress tests;
the owner has requested a follow-up on the CI timeout. The existing bundle-size
advisory remains, and phone evidence uses emulation. Local demo: http://127.0.0.1:5181/.
M09 still awaits owner review; no push or
deployment is authorised.

18 November CI stress-timeout follow-up (owner-reported eight-ball test timeout):
Reproduced the default five-second timeout locally under full-suite contention;
the sixteen-ball/reset stress test also timed out in that run. Both deterministic
stress tests now have a scoped 30-second allowance. The eight-ball test calculates
arena planes once per tick and aggregates minimum clearance and the first invalid
serve recipient across every ball/tick, removing repeated passing matcher overhead.
The same seed, two full replays and 45-second simulation ceiling remain; damage,
collision-cap and replay assertions remain, with an explicit eight-ball peak check.
No simulation, balance, global timeout, retries or worker policy changes were made.
Validation: all 26 focused tests pass; all 695 tests/121 files pass in three
consecutive default-worker runs (7.21s, 8.28s, 7.80s). Format/lint/types and the
CI-path build pass. The production version label also passes desktop and phone
browser checks at root and Pages paths. Existing chunk-size advice remains;
remote Linux CI rerun is pending. M09 awaits review; no push/deployment authorised.

18 November sequential-win amendment (owner request): every won level now advances
to its immediate successor, capped at 100. This supersedes the earlier accelerated
promotion and Bayesian calibration rules. Removed the unused skill-estimation
machinery. Existing saves retain their current challenge, best completed level,
history and tokens; loss/demotion and debug navigation rules remain intact.
The regression reproduced 70 → 75 under the old streak rule; it now requires 71.
Unit coverage checks all 100 levels, all 2–16 rosters, histories, token balances,
long win streaks and reloads. All 695 unit tests, format/lint/types, the root build
and eight production Chromium progression checks pass, including real 1 → 2 and
restored-streak 2 → 3 wins and their Next Level/reload paths. Evidence and local-demo
instructions are in `docs/LEVEL_LADDER_REVIEW.md`. The existing bundle-size advisory
remains; remote CI/physical-device checks are not claimed. M09 awaits owner review;
no push or deployment is authorised.

18 November empty-Best presentation amendment (owner request): main-screen and
Settings Best lettering is omitted until a level has actually been won. The replay
row moves up when Best is absent. Wins show the completed peak; Reset progress
removes it again without hiding the level. Saved progress and nonvisual numeric
status remain intact. All 696 unit tests, format/lint/types, the root build and four
production Chromium reset/win checks pass after correcting the screenshot fixture's
victory-control timing. Existing bundle-size advice remains. Evidence and limits
are in `docs/PROGRESS_RESET_REVIEW.md`; the local demo is http://127.0.0.1:5181/.
M09 awaits owner review; no push or deployment is authorised.

18 November bat-air sound amendment (owner listening feedback): replaced the
robotic pitched FM swish with a broad filtered pink-noise air texture. Actual bat
speed still controls its loudness/brightness and position controls pan; rest,
pause and effects mute stay silent. The revised curve keeps ordinary steering
within about 1dB of its previous measured RMS while softening maximum-speed
movement by about 11.6dB. One owned noise chain replaces the FM voice; there are
no per-movement allocations or new contexts/timers. Seven matched native offline
fixtures cover rest, slow/normal/fast movement, alternating strokes, music and mute;
all remain unclipped and rest/mute are exact silence. See `docs/BAT_AIR_REVIEW.md`
for playable before/after clips, raw measurements and listening limits. All 699
unit tests, format/lint/types, the root build and five production audio/Settings
browser checks pass. Existing bundle-size advice remains. Local listening demo:
http://127.0.0.1:5181/. M09 awaits owner review; no push/deployment authorised.

19 November local diagnostic-build amendment (owner request): Settings Report and
Test now require development or explicit `local-debug` mode, including their action
handlers. Normal deployment builds omit their labels/targets and Reset progress
fills the row. `pnpm build:local` and `pnpm preview:local` provide an optimised local
copy in ignored `dist-local/`; default builds and Pages still use release `dist/`.
Build identity includes the mode. Vite's reserved `local` mode name was rejected
on the first local build and corrected to `local-debug`. All 704 unit tests,
format/lint/types, root/local/Pages builds and twelve native Chromium checks pass:
five release, five local and two Pages release scenarios. Desktop/touch captures
and reproduction commands are in `docs/LOCAL_BUILD_REVIEW.md`. Existing bundle-size
advice and physical-device limits remain. Local debug demo: http://127.0.0.1:5182/.
M09 awaits owner review; no push, remote workflow or deployment authorised.

19 November bat-glide listening amendment: the owner found the continuous air
texture papery in the game. It is replaced by a brief, rounded sine glide on
intentional strokes, with no noise layer. Small corrections are silent. Stroke
packet grouping, 80ms rest rearming and a 180ms reversal interval avoid chatter;
each cue ends after 140ms. One owned oscillator/gain/panner replaces the noise
chain, with no per-stroke voice allocations. Seven matched offline fixtures include
a repeated-stroke game mix; an additional native real-time gameplay clip records
music at 20%, max effects and ordinary virtual mouse movement. No page errors;
the human stays alive. See `docs/BAT_GLIDE_REVIEW.md` for listening evidence and
limits. All 707 unit tests, format/lint/types, root release/local builds and five
production audio/Settings browser checks pass. Existing bundle-size advice remains.
The sound needs owner listening review; no push or deployment is authorised.

19 November unpitched-swipe listening amendment: the owner heard the short sine
glide as a tom drum. Removed its oscillator and pitched body. A filtered pink-noise
pass now has a gradual cosine rise and longer fall over 280ms, low body/high edge
reduction and no resonant filter. Retained packet grouping to avoid the earlier
paper-like input flutter; increased the retrigger interval to 300ms so complete
swells cannot overlap or be chopped short. The actual game capture uses lowered
music, maximum effects and normal virtual steering, with no page errors. All 708
unit tests, format/lint/types, release/local builds and five production browser
checks pass. Seven matched audio fixtures stay below the peak bound; rest, tiny
corrections and mute are silent. See `docs/BAT_WHOOSH_REVIEW.md` for before/after
and in-game listening evidence. Existing bundle advice and device limits remain;
owner listening approval is pending. No push/deployment is authorised.

19 November quieter-swish amendment (owner request): halved only the swish source
amplitude (-6.02dB), retaining its sound character, envelope, triggers and pan.
Other effects, music and saved volume controls retain their levels. Normal/fast
native captures measure about -6.1/-6.2dB; seven offline fixtures pass with rest,
tiny corrections and mute still silent. All 708 unit tests, format/lint/types and
release/local builds pass. The real-game clip and `docs/BAT_WHOOSH_REVIEW.md` are
refreshed; no further broad browser suite was needed for a source-gain trim.
The local demo remains http://127.0.0.1:5182/. M09 awaits owner review; no push or
deployment is authorised.

19 November owner-tuned swish tests: retained the owner's multiplier changes
(0.25, then 0.125) and updated unit expectations for slow, ordinary (0.03203) and
maximum (0.05) gain. The offline whoosh review's minimum RMS floor is now 0.002 to
match this quieter intentional tuning; historical glide thresholds stay intact.
All 708 unit tests, including ten swish tests, and format/lint/types pass. No audio
capture or build was rerun for these test-alignment follow-ups; existing listening
clips retain the preceding 0.5 multiplier. M09 still awaits owner review.

19 November deployed diagnostic-button correction: the owner reported Test still
visible after an Actions deployment. Reproduced both buttons leaking locally by
building production mode with NODE_ENV=development; the old DEV-based gate produced
five desktop buttons instead of three. Vite now defines an explicit diagnostic
flag from build/serve command, explicit mode and preview state, independent of
NODE_ENV. Root/Pages release builds hide the actions; local-debug retains them.
Build fingerprints include the resolved profile/helper. Both Actions workflows
now force production mode/NODE_ENV and run short startup plus desktop/touch Settings
checks before uploading, without simulating a match. All 712 unit tests, nine
focused tests, format/lint/types, root/local/Pages builds and nine browser checks
pass across adversarial release, local and exact software-WebGL CI-gate cases.
See the correction record and renders in `docs/LOCAL_BUILD_REVIEW.md`. Existing
bundle advice remains. The actual remote run environment/public-site update is
unverified; no push, workflow trigger or deployment is authorised. M09 awaits review.

19 November production-optimisation audit (owner request): inspected actual live
assets at citadel.davidjelliott.com, serving 9b9366b/build 3f8796979c3490e1. The entry
uses production React/minification without HMR/source maps, but rolling debug frame
capture remained. Release now allocates no recorder, retains no frame/marker/spike
buffers, omits diagnostic pause snapshots and exposes no capture hook. Local-debug
retains the reporting facility; adaptive-resolution timing and quality budgets
remain. Compiler minification/CSS splitting/tree shaking/no-source-map choices are
explicit; the CI startup gate checks served entry/preload chunks for development
React/HMR. All 714 unit tests, format/lint/types, release/local builds and eight
native browser checks pass (five release, three local). See
`docs/PRODUCTION_BUILD_REVIEW.md` and its raw audit. Existing large-chunk advice
and Windows/physical-device limits remain; this is not an FPS improvement claim.
The public deployment predates this hardening. No push/deployment authorised;
M09 still awaits owner review.

19 November Low-graphics dimming correction (owner report): the direct-rendered
black veil used a linear brightness multiplier as display-space alpha, making the
arena nearly black beneath Settings or settled results. The veil now converts the
same gain to display space before blending, retaining about 0.41 display gain for
the intended 0.14 linear value. The existing veil and one reused Color handle this;
no passes/targets/effects are added, and composer/foreground brightness remain.
All 718 unit tests, format/lint/types, root/local builds and four native production
browser checks pass across desktop/touch Settings, real Low win and reduced-effects
Low loss/demotion. The win fixture now waits for settled result dimming. Comparison
renders and limits are in `docs/GRAPHICS_QUALITY_REVIEW.md`; local demo 5182 is
rebuilt. Existing chunk-size advice remains; physical-device evidence is not
claimed. M09 awaits owner review; no push or deployment authorised.

17 November level-owned roster amendment: the owner requested removal of player-count
selection, then refined the tuning format from JSON to TypeScript formulas with per-level
overrides. `apps/web/src/simulation/levels.ts` now owns every existing level feature,
including nested bot parameters, with the previous non-roster curves preserved.
The first 20 levels never exceed seven players; all starting rosters exclude three.
Later levels use a deterministic weighted itinerary over 2 and 4–16, with six weighted
three times each other count. Level 1 remains six. Retries/reloads retain the same
roster. Saved levels/history/bests survive legacy roster preferences; pending results
change only the following attempt, and debug rosters never write progression.
See `docs/LEVEL_TUNING.md` for tuning instructions and review evidence.
Checks: 623 unit tests / 114 files, formatting/lint/types, root/Pages builds,
36 selected root browser scenarios across corrected runs and seven final Pages-path
checks pass. Existing chunk-size advice and physical-device limits remain. Rendered
2/4/6 desktop/phone evidence is in `docs/reviews/m09/level-tuning/`; the live local
demo runs at `http://127.0.0.1:5179/`. Tuning checkpoint: `b04e794`; UI/evidence
follow separately. M09 still awaits owner review; no push or deployment occurred.

14 November local commit handoff: the owner subsequently authorised splitting
and committing all reviewed changes. This supersedes the earlier temporary
no-commit instruction; it does not authorise pushing or deployment. Nine focused
code commits isolate the reversible camera change, followed by a review/evidence
commit containing documentation, reproduction tools and the two remaining stale
browser-assertion corrections.

| Commit | Scope |
|---|---|
| `bfa9d1e` | Neutral camera, symmetric shimmy and danger zoom |
| `5b0975f` | Foreground framing and complete plinth margin |
| `4866517` | Viewer-relative upright victory star |
| `098d5d7` | Deterministic idle-bot attention |
| `9256409` | Authoritative level-specific bat profiles |
| `53dda95` | Speed-based, bounded ball trails |
| `156d624` | Touch Pause, Settings spacing and optional serve guide |
| `9d8cd01` | Current/best level display and save migration |
| `007ac01` | Gradual adaptive resolution and local frame diagnostics |

Each code commit was checked from an exported staged snapshot, independently of
uncommitted files, with format/lint/type checks and the full unit suite available
at that point (523→552 tests). The final evidence commit also passes these checks.
Source/evidence hashes match the pre-split backup; only review metadata changed
to record the authorised commits. The earlier native browser and software Pages
smoke results remain documented below; this commit-only handoff does not claim a
new browser or physical-device run. M09 remains awaiting owner review. No push,
manual deployment or remote workflow run was performed.

14 November further playtest feedback: the owner authorised all remaining TODOs,
including smooth adaptive resolution and hiding the captured-desktop Pause button.
The touch button now says PAUSE. Procedural Settings exposes a persisted serve-only
guide toggle, off by default including old preview preferences; rendering no
longer computes incoming/return or curved-serve forecasts. Quiet scene lettering
shows current level/player count and Best. Save version 3 preserves and migrates
progress while counting newly unlocked/real played levels toward the peak;
debug navigation never raises it. Trails use fixed-size time history and buffers,
retain spin bands, and encode speed consistently across render frame rates.

Resolution adapts toward 60fps in small 2.5% reductions with warm-up, sustained
pressure, cooldown and slower 1% recovery. Isolated long stalls, pause and CPU-heavy
simulation/audio do not cause resolution drops. CSS framing, control targets and
physics stay fixed. Bounded local frame evidence and asynchronous GPU samples
are available through `window.__citadelPerformance()`; nothing is uploaded.
Four 30s native Chromium sessions cover level 7/100, one/six tabs and phone-sized
rendering. P95 intervals are 16.7–16.8ms; startup spikes remain. A separate GC trace
finds a roughly 194ms Start dispatch and no recorded V8 GC event over 2.688ms. A DPR2 1920×1080
pressure run moves scale 1→0.75 in ten 2.5% steps, retains CSS width, and finishes
with a 16.7ms last-120-frame p95 interval. These Mac measurements do not reproduce
David's Windows machine or physical mobile; those retests remain open.

See `docs/WINDOWS_FEEDBACK_REVIEW.md` and `docs/reviews/m09/windows-feedback/`.
552 unit tests / 101 files pass. The first selected browser run passed 20/21;
its remaining assertion expected the old save schema and was corrected while
retaining demotion behaviour checks. All twelve corrected progression/settings/feedback
cases pass on rerun; five final Settings/feedback cases pass again after moving
current/best text into the short-screen panel header. Root and Pages production
builds and full-repository format/lint/type checks pass. Final Pages-path software
viewport/refresh smoke passes with CI software WebGL (31.3s including setup).
The stable production demo at `http://localhost:5179/` is refreshed. The earlier
foreground-padding rollback patch was refreshed against adaptive-resolution wiring
and reverse-checked again; it preserves the new performance code.
The existing bundle-size advisory remains. No commits, staging, push or deployment;
M09 still awaits owner review and later milestones remain unstarted.

14 November Settings padding correction: the prior foreground-framing change did
not address space inside Settings. Resume/Restart now have a 24px bottom inset
instead of 10px. Shared panel geometry/layout retains 44px controls and slider
separation down to 320px-high screens. Projected geometry tests cover six sizes
in both input modes; all four production Settings/Restart browser cases pass,
with final desktop/phone/landscape captures in
`docs/reviews/m09/settings-padding/`. The root build passes with the existing
bundle advisory. A full unit run alongside Chromium hit two simulation timeouts;
the isolated rerun passes all 540 tests in 95 files. The demo is refreshed at
`http://localhost:5179/`. No commits, push or publication. The owner's subsequent
Windows Chrome feedback is recorded only as five unchecked proposals in
`TODO.md`, awaiting review; those proposals have not been implemented.

14 November playtest feedback: the owner authorised all six TODOs and explicitly
requested **no commits**, so these changes remain unstaged and uncommitted above
`02fb6d2`. Camera drift is removed; bat-driven shimmy returns to exact centre and
danger zoom remains. Foreground framing reserves 6% below the complete plinth,
including the danger-zoom envelope. Idle bots follow visible distant balls with
bounded deterministic variation separate from gameplay RNG; interception and
serve tactics take priority. Five-level blocks introduce standard/shallow/deep
convex bat profiles with the existing physical width ramp; collision, forecasts,
bot planning and rendering share their geometry and profile changes are announced.
The victory star now has an outer point facing screen-top for every viewer.
The owner confirmed David may share the existing public playtest URL; no message
was sent and no publication occurred. The camera-centre change and foreground
framing each have a separate reverse-checked rollback patch in
`/private/tmp/citadel-playtest-review-2026-11-14/`.

Evidence and review instructions: `docs/PLAYTEST_FEEDBACK_REVIEW.md` and
`docs/reviews/m09/playtest-feedback/`. 539 unit tests / 95 files pass. The native
Chromium suite initially passed 83/86 cases; three stale test assumptions were
corrected and all seven cases in their files pass on rerun. New profile briefing
and debug-progression coverage passes. Full-repository `vp check`, root/Pages
production builds and the Pages-path software-WebGL viewport/refresh smoke test
pass. Final render evidence covers 2/4/6-player profiles and 2/6/16-seat upright
victory morphs; eight short isolated sixteen-ball stress samples report p95 frame
intervals 16.7–16.8ms and zero collision caps/errors on this Mac. Physical
iPad/iPhone Safari and sustained performance remain unverified. M09 awaits owner
review; M10 has not begun. No commit, push or deployment.

14 November CI formatting correction: `docs/reviews/m09/bot-serving/report.json`
now follows the repository formatter's compact numeric-array style. Parsed report
data is unchanged. The full repository `vp check` command used by Pages CI passes;
this correction is isolated in local commit `e3a738c`. No workflow change, push or
remote rerun was performed.

14 November Settings restart amendment: the procedural panel now has adjacent
Resume and Restart buttons on desktop and touch. Restart uses the same return-to-title
path as Back: it creates a fresh attempt, clears live steering/capture/audio state,
preserves the mounted board transition, and retains saved level, roster, fortress
and settings. An unfinished attempt is abandoned without recording a loss. Debug
navigation returns to the real saved challenge. Both buttons retain distinct
44px targets and rendered/native alignment on short and rotated screens.
Checks: 522 unit tests / 92 files, full-repository `vp check`, root production build
and 21 selected native Chromium browser checks pass. Four final Settings checks
also cover desktop keyboard activation, touch restart, debug exit and rotated
targets. The exact Pages viewport/refresh smoke case passes separately with CI's
software-WebGL renderer. Final desktop/portrait/landscape frames are under
`docs/reviews/m09/settings-restart/`. A rotated screenshot now waits for a draw
after the ResizeObserver buffer clear. The stable demo at `http://localhost:5179/`
is refreshed. Physical-device Safari validation and the existing bundle advisory
remain open; no push, deployment or remote workflow run was performed.

14 November anchored menu revision: the owner requests a stable bottom control
stack and title near the middle. One pixel-space layout now serves every width,
orientation, input mode and result state; there is no side-column switch. Normal
height screens keep the controls in the bottom third, with tighter gaps/targets
on short screens to retain readability. World title lettering projects to a stable
near-centre anchor after camera fitting, retains its floor reflection/rise/sink,
and fits within a screen-space width budget. Its tilt and arena fit vary continuously;
the old aspect-ratio title camera lift is removed. This supersedes the prior partial
tablet fix. See `docs/ANCHORED_MENU_REVIEW.md`.
Checks: all 521 units / 92 files, scoped format/lint/types and root build pass.
The final fifteen production browser checks pass, including width/height sweeps,
natural win/Next, the three-loss reset, pointer responsiveness, title roster morphs
and mobile control reach. Settings and title-preview checks also passed earlier.
Five final renders are under `docs/reviews/m09/anchored-menu/`; the stable demo at
`http://localhost:5179/` is refreshed. Physical-device review and the existing bundle
advisory remain open. No push or deployment is authorised.

14 November win/loss reset check: every win clears the consecutive-loss streak.
The save loader now also drops a stale loss counter/demotion when the latest saved
result is a win. Unit sequences cover two losses, a win, reload, then exactly three
new losses at 2/6/16 seats and levels 1/35/99/100. A production browser fixture
restores a recorded win with an inconsistent counter, then plays three ordinary
losses across reloads: the first two retain level 2; only the third demotes to 1.
The live first-win/Next test checks the reset and the next level's retry warning.
No health, RNG or results are forced during those played losses.

14 November responsive menu correction: title controls stay centred through tablet
aspect ratios and the 700px compact-width boundary. Only short, wide screens use
the side layout, with continuous height/aspect interpolation instead of an
orientation switch. The title always uses the actual viewport dimensions, keeping
both sides of the compact breakpoint consistent. Unit regressions reproduced the
original 163–168px horizontal jump before the fix, and cover centred projected
controls, one-pixel resize continuity and reachable short-screen targets.
Checks: all 517 units / 91 files, twelve selected production browser scenarios
and both final mouse/touch resize regressions pass. Scoped format/lint/types,
diff check and the root build pass. Rendered 699/700px, tablet and short-phone
evidence is in `docs/reviews/m09/responsive-menu/`; the stable review build at
`http://localhost:5179/` is refreshed. A pickup-seed browser fixture now explicitly
selects its calibrated four-seat roster after the prior six-player default change.
Physical-device validation and the existing bundle advisory remain; no publishing.

14 November default roster amendment: fresh, missing or invalid solo preferences
start at six players. The owner explicitly chose to remember subsequent player-count
adjustments, so valid saved rosters (including sixteen) remain intact. Existing
settings, seat clamping and progression retain their storage contracts. Seeded
gameplay browser fixtures explicitly select four; fresh-load checks exercise the
six-player default and actual title controls on desktop and touch.
Checks: 514 unit tests / 90 files, all 23 selected production Chromium browser checks,
scoped format/lint/types, diff check and root build pass. Desktop and phone fresh
title screenshots are in `docs/reviews/m09/default-roster/`. The stable local review
build at `http://localhost:5179/` is refreshed; existing bundle-size advice remains.
No physical-device validation or publication is claimed.

13 November serving/tactics checkpoint: moving launches now inherit the same signed,
100ms remembered swipe curve as returns. A stationary bat launches straight; speed,
shot credit and serve arming remain intact. A bounded, read-only fixed-step guide
previews the held-ball curve. Higher-level bots cache visible pickup/bank targets,
briefly hold covered shots and launch at openings or a bounded deadline. Incoming
defence preempts attack, consumed targets invalidate immediately, and planned
straight bot shots let aiming motion settle. Early levels retain simpler tactics.
Checks: 510 units / 90 files, scoped check and root build pass. Twenty selected
production browser scenarios have passing coverage (nineteen
initially plus all four serving cases after fixing a stale-roster test setup).
Rendered desktop/phone evidence covers both curve signs at 2/4/6 seats, a stationary control, sixteen seats,
and a real-physics held-ball duel that scores through an exposed bank. Eight isolated
sixteen-ball stress samples at 6/8/12/16 seats retain zero collision caps/errors and
16.7–16.8ms p95 frame intervals on this M2 Pro; sixteen-seat simulation p95 is about
13.5ms. These short samples do not validate physical Safari or sustained load.
See `docs/SERVING_TACTICS_REVIEW.md`. No publication or later milestone authorised.

13 November roster/variety checkpoint: the experimental local ceiling is now
sixteen players, with distinct seat colours, extended preference/progress validation,
larger regular polygons, adjacent-bank serve reach and camera scaling. Five symmetric
families mix between levels; compact/spacious scale anchors and walls together.
The last two levels retain classic geometry. Large outline matching is bounded,
star returns preserve notches, and actors grow/retire within the moving board.
Lighting stays at six point lights; large rosters use a single floor reflection.
Checks: 501 units / 87 files, twenty selected root browser scenarios have passing
coverage (nineteen plus a phone touch-authored rerun), 42 layout views, eight stress
captures and six star-return frames. Isolated warmed 120-frame M2 Pro samples are
near 60fps through sixteen players and balls, with zero collision caps/errors;
physical-device readability, sustained performance and the final cap await review.
See `docs/ROSTER_VARIETY_REVIEW.md`. Root build/scoped checks pass; no publishing.

13 November scene settings / all-sound amendment: minimal procedural settings
replace the React pause/help/experiment/statistics UI. Only Resume, independent
Sound Effects and Music volumes, and desktop sensitivity remain. Pause and audio
recovery also render in the scene; native transparent semantic controls remain
for accessibility. Every event cue and swish uses the effects bus; arrangement
answers use a separate score voice. Volume changes work during result tails,
muted channels skip new synthesis, and old preferences gain a bounded effects
volume. Hidden test-only ordinary configuration/export actions replace removed
experiment controls; no match-state writes or native mouse capture are exposed.
Checks: 492 units / 85 files; all 69 native browser scenarios have passing coverage
(65 plus four updated natural-round/scene-pause reruns), six 2/4/6 renders,
actual all-effects/music/blocked auditions, scoped check, diff check and root build.
Cross-bus muted output is effectively zero; audible effects peak below .38. UI
projection during paused rotation has explicit render/target alignment coverage.
Physical-device review and the existing bundle advisory remain.

13 November roster/variety amendment: the owner explicitly raises the local test
ceiling from six to sixteen players and asks for more varied level layouts. Keep
all level shapes symmetrical and deterministic, preserve existing player/progress
identities and evaluate readability/performance before selecting a final sensible
limit. This extends local M09 feedback work; it is not M10 or publication approval.


13 November debug navigation amendment: the owner explicitly requests + and -
level traversal that cannot change saved progress. Plus/equals/minus and numpad
Add/Subtract start unranked previews at bounded levels 1–100, with normal reading
holds and morphs. DEBUG - PROGRESS NOT SAVED is rendered continuously. Backspace
or the existing Back action exits to the saved level. Editor targets, modifiers
and key repeats are ignored. All debug results bypass progression recording.
Checks: 485 units / 83 files, two production browser tests (including a complete
round and unchanged stored progress/preferences), rendered desktop/phone evidence,
scoped check and root build. No publication is authorised.

13 November pickup checkpoint: landed supplies now rebound on actual circle
contact while ownership and awards remain independent. Queries, serve guides and
bot forecasts see the physical obstacle. Brighter 0.85s pooled flights/streaks
finish with a bank ring and +1; real new colliders remain visible throughout.
Reduced motion uses a stationary award. Checks: 483 pickup-era units, two root
pickup-enabled difficulty cases, eighteen actual 2/4/6 desktop/phone collection
renders, zero errors/caps, scoped check/root build. The unchanged bounded ten-second
sixteen-ball stress coverage now permits fifteen seconds of test runtime after
its longer surviving flight crossed the old five-second deadline.

13 November curve / bat-width checkpoint: maximum flight turn increases to
64.5 degrees; signed spin adds tangential surface grip on wall and paddle bounces
without changing speed. Wall banks retain 72% of spin. Bots and forecasts share
the rebound helpers. Existing level width ramp (135% -> 100% -> 70% at 1/50/100)
is verified and the duplicate TODO request is satisfied by that shared system.
Checks: 481 unit tests / 82 files, fifteen selected root browser scenarios have
passing coverage (two loss fixtures now naturally lose with seed 1 after seed 2
began winning under the new spin), eighteen 2/4/6 desktop/phone forecast renders,
clean scoped check/root build, deterministic new traces and zero collision caps.

13 November symmetric arena checkpoint: classic / wide / faceted families change
in ten-level bands, retaining equal geometry for each seat. Shared convex wall
outlines feed collision, bots, placements, rendering and camera. Families remain
frozen through elimination and retry, and shape changes appear in the reading
briefing before play. Level 100 retains classic geometry and sixteen balls. Checks:
478 unit tests / 81 files, eight root browser difficulty/reading cases, eighteen
2/4/6 desktop/phone renders, scoped check and root build. Zero rendered errors or
seeded variant collision caps. Review evidence is in the pre-signoff tweak review.

13 November board continuity checkpoint: title, Back, Retry and Next Level now
morph from the actual displayed board, including a partially or fully revealed
victory star and its central paddle, containers, mark and light. Revived actors
and health grow from the floor; rails and camera framing interpolate. The same
canvas stays mounted. A bounded ordered outline matcher preserves concave star
notches without the simulation matcher convexifying them. All new rounds reset
effect/event tracking even when animated. Reduced motion retains its opt-out.
Checks: 474 unit tests / 80 files, eighteen desktop/phone 2/4/6 renders, clean
format/lint/types and root build; browser coverage is recorded in the tweak review.
The owner also added curve/spin bounce, bat-size progression, pickup rebound and
bank transfer clarity, and minimal scene settings. These extend this local M09
amendment; no publication or later milestone is authorised.

16 November transition jam (uncommitted): the owner requested an exploratory
quality pass and explicitly prohibited commits. Elimination, preview, victory and
next-board morphs now retract full-size posts vertically, reshape only while they
are hidden, then raise the new posts after the outline settles. Retargets retain
the currently visible post pose; floor clipping includes neon and shadows.
Quintic easing reserves a 15% / 70% / 15% sequence, with bounded fortress speed.
A symmetrical rounded arena family adds outward wall bows to the itinerary;
collision and presentation share its convex outline. Continuous wall tracing,
removed small supports and fading side glazing reduce transition clutter.
The local studio at `/morph.html` provides selectable scenarios, profiles, slow motion
and timeline scrubbing. Checks and authored desktop/phone captures are recorded in
`docs/MORPH_TRANSITION_REVIEW.md`. This remains a local M09 experiment for owner
review; no commit, push, deployment, or later milestone was authorised.

16 November transition continuity follow-up (still uncommitted): the owner
reported remaining snaps and edge strokes ending partway along walls. Wall
sections now share world-space corner joins without length-dependent mitre clamps;
plinth tracing uses explicit closed rings instead of angle-threshold creases.
Screen-space neon expansion now extends the stroke depth slope, correcting
self-occlusion reproduced by a GPU fixture (1,430/1,430 visible stroke pixels
versus 1,128 previously, with real foreground occlusion retained). Reflections
fade through mode changes and live-morph captures preserve the actual post lift.
The studio holds its finished pose and prepares subsequent examples on the same
canvas. Review evidence and actual checks remain in the morph transition review.
No commit, push or deployment was authorised or performed.

16 November post-base refinement (uncommitted): the owner liked the reflection
but wanted the post bases visible above the floor. Every selected corner post
now rises fully instead of using corner-angle strength as a permanent partial
retraction. Settled bases sit at Y 0.08, above the Y 0.025 reflective floor; the
retraction travel still takes the entire post below floor level. The reflection
is retained. Focused post/camera/transition tests, check/build and refreshed
rendered evidence are recorded in the morph transition review. No commit made.

16 November small-roster spacing (uncommitted): the owner reported mayhem on
two- and three-player boards. The owner confirmed the requested final linear
dimensions: three-player arenas now use 1.6x and two-player arenas 1.3x
their previous dimensions, across all variants and elimination targets. Four or
more players retain their previous sizes. Bats, rails, health pieces, ball speed
and triangle fortress inset retain their existing world-space dimensions; larger
morphs use the existing bounded-speed extension. Checks: 570 unit tests, clean
check/root build, three native browser scenarios covering three two-player rounds,
one three-player round, rematches and two-player input reach, plus refreshed
morph captures. Review in `docs/MORPH_TRANSITION_REVIEW.md`. No commit made.

16 November local commit authorisation: the owner requested committing the
current jam, superseding the earlier no-commit hold for this work. The checkpoints
separate transition/rendering polish, two-/three-player arena spacing, and the
local studio with rendered evidence. Each code checkpoint is validated from its
staged snapshot before committing. Code checkpoints are `d86f1c6` (569 tests)
and `12c65ca` (board spacing, 570 tests); both passed check and build.
This authorises local history only; no push,
manual deployment, M09 sign-off or later milestone is implied. Device-validation
limits remain in `docs/MORPH_TRANSITION_REVIEW.md`.

13 November pre-signoff TODO tweaks: the owner authorises the five newly added
TODO entries, with incremental local review as each lands: elimination spectacle
and synthesized sound / player-credit fireworks; a more strongly curved paddle
front for skill-based impact aiming; an obvious held-ball threat effect; continuous
board transitions across title, round and victory states; and level-specific arena
shape variations. These are amendments to the current local M09 review, not approval
of M10 or remote publication. Keep each item separately reviewable and record its
checks and rendered evidence. The owner selected symmetrical shape variations.
First entry is implemented locally: instanced elimination destruction, a generated
bass/noise explosion, and three short pooled fireworks for actual player-credited
kills. `docs/PRESIGNOFF_TWEAKS_REVIEW.md` records the review. Checks: clean scoped
format/lint/types, 467 unit tests / 77 files, 9/9 root browser loss/audio/scene checks,
root production build and ten desktop/phone renders. Both synthesized auditions
have nonzero output, peaks below 0.32 and zero browser errors. Existing large-chunk
advisory and physical-device review remain. The second entry is also implemented: the real bat bow tightens from radius 2.2
to 1.55 while preserving its standard chord span, with stronger bounded contact
steering. Wall fitting uses actual clearance over the full sector. Checks: 469
unit tests / 78 files, all 22 selected root browser scenarios have passing coverage
(20/22 initially, then the two losing-round cases with a naturally losing seed for
the new geometry). The old seed now wins, so progression is still exercised by a
real loss, not a state edit. Ten authored aiming renders show centre/left/right
returns and zero browser errors. New physics traces retain old digests for review;
wall-only replay behavior and 30/60/144-FPS equivalence remain checked. Remaining
two entries remain. Held-ball threat presentation is implemented as the third:
coloured energy rings and short aim chevrons track every visible holder and clear
on launch. Reduced mode stays static; two instanced draws bound the cost at sixteen
queued balls. Checks: 471 unit tests / 79 files, complete native mobile 2/6-player
rounds and twelve held/launch/reduced renders with zero browser errors. Review
links are in `docs/PRESIGNOFF_TWEAKS_REVIEW.md`.

13 November reading-time / isolated-input follow-up: the owner requests longer
level messages at a reasonable reading speed and confirms the game must wait
before moving. Budget all visible words at 180wpm, add 0.5s to notice the copy,
reserve at least 2s fully raised, then add separate 0.4s rise / 0.45s sink and
round upward to a quarter-second. A nine-word extra-ball/demotion-risk briefing
lasts 4.5s; the first-level message lasts 5.25s. The session sets its authoritative
pregame countdown at Start; balls stay ready and playing time stays zero until
it ends. Pause freezes that countdown. The pure simulation's default 1.5s remains
for standalone fixtures; browser sessions set their calculated duration explicitly.
The final three seconds show a centred `3`, `2` and `1` with rising synthesized cues on
the effects bus. The briefing remains readable above the countdown. `GO!`
starts on the first playing tick with a brighter camera rush and an ascending
chord. Reduced effects shows steady lettering at the same times.
A human win displays a single `YOU WIN` result heading. Its lettering swells and
brightens once, then sheds gold sparks over the victory star and fireworks. The
heading stays readable until the player leaves the result. Reduced effects shows
the steady heading immediately.
December follow-up: the scene labels and level briefing use the neon alphabet
captured into procedural textures with a dark outline. Countdown and result
effects use particle captures of the same alphabet. CITADEL keeps its bevelled lettering.
Result titles resolve to a transparent HDR capture at 256 texels per glyph and
recede during navigation to the title or next briefing. The captured lettering
feeds bloom through its alpha coverage. Reduced effects displays the held title immediately.
The elimination heading reads FAILED and holds the same fit through the end of the round.
A demotion replaces it with one foreground DEMOTED heading and a destination level
underneath. The retry briefing labels that destination with its main level heading.
The owner also reported automated tests disturbing the system mouse. The native
run was stopped. All browser specs now use an enforced document-local input hook
for capture/fullscreen and synthetic movement through the real adapters; no native
pointer lock or system mouse movement is needed. See `docs/BRIEFING_TIMING_REVIEW.md`
and `docs/reviews/m09/briefing-timing/`. Implementation: `d72b3e7`.
Validation: 463 unit tests / 75 files pass. All 65 root browser scenarios have
passing coverage: 60/65 initially, then all five corrected test expectations pass
on rerun. The final Pages selection passes 21/21. Changes account for countdown vs playing time, capture-origin resets,
clamped flick setup and the longer real-time wait. The native run stopped at the
owner's request is excluded from those totals. Scoped format/lint/type checks pass;
global format checking reports the owner's concurrent TODO edits, left intact.
Root/Pages builds pass with the existing ~970kB main-chunk advisory. Six authored
late-hold renders and a phone clip report zero browser errors. M09 awaits review.

13 November level-briefing amendment: the owner requests feedback beneath the
reflected LEVEL string when a key challenge parameter changes, plus clear advance
notice of whether losing the coming attempt causes demotion. World-space captions
now announce extra balls, pickup introduction/budgets, cumulative bat-width and
bot-reaction milestones, and speed increases between them. Level 100 calls out its
extra ball and elite bots. Comparison uses the actual previous same-arena attempt,
so skipped levels retain unlocks and retries do not falsely announce an upgrade.
Each introduction also states LOSS RETRIES LEVEL NN, LOSS DROPS TO LEVEL NN on the
third-loss attempt, or LEVEL 01 IS THE FLOOR. These stakes are frozen per attempt,
with the same challenge/arena rules as actual progression. Existing demotion-result
text is retained. Captions rise/sink and reflect with the level; the countdown and
existing easy-to-hard physics/bot ramp are retained. See `docs/LEVEL_BRIEFING_REVIEW.md`
and `docs/reviews/m09/level-briefing/`. Validation: clean `vp check --fix`,
456 unit tests / 73 files, 16/16 root production browser checks and 12/12 Pages
checks. Both builds pass with the existing ~969kB main-chunk advisory; ten authored
renders have zero browser errors. Physical-device readability remains open.
Local implementation: `c546258`. M09 awaits review.

13 November loss-navigation correction: the owner found Watch confusing because
it only hid the result card, and requested Back/Retry. The scene loss menu now
renders BACK and RETRY. Back resets the abandoned match to a paused title preview
on the same canvas, retaining the selected player count, fortress and saved next
challenge level/demotion. Start is available again; Retry still starts immediately.
The obsolete watching state is removed from session, rendering and review fixtures.
Neither action records an extra result. See `docs/BACK_RETRY_REVIEW.md` and
`docs/reviews/m09/back-retry/` for the rendered 2/4/6 desktop/phone controls and checks.
Local implementation: `0a2bc62`. Validation: clean `vp check --fix`, 449 unit
tests / 72 files, root production browser selection 10/10 and Pages loss-navigation
selection 4/4. Both builds pass with the existing ~967kB main-chunk advisory. Six
rendered fixtures report zero browser errors. Physical iPad/iPhone review remains
open. M09 awaits review; this correction does not authorise later milestones or publishing.

12 November returning-melody amendment: the owner likes the new musical variety
but requests regular returns to the original tune, with small per-bar instrument,
effect and harmony changes. The original call/answer now opens the first groove
and returns for two bars in each eight-bar phrase, with original notes/rhythm and
canonical harmony shared across every round variant. Newer melodies remain between
returns. Bounded filter, echo, pan and articulation changes colour each bar;
sparse quiet one-ball harmony and bell/answer/FM accents support the tune while
ball tiers retain their fuller orchestration. The staged hats/snare/kick opening,
build/drop timing, live feedback and simulation/audio-clock separation remain.
See `docs/MOTIF_RETURN_REVIEW.md` and `docs/reviews/music/motif-return/` for actual
graph auditions and validation. This is an explicit audio follow-up, not approval
of a later milestone or public deployment. Local implementation: `a18235c`.
Validation: clean `vp check`, 449 unit tests / 72 files, root and Pages production
builds, 3/3 root browser audio checks and 5/5 Pages browser audio/Retry checks.
Two actual-graph auditions have nonzero output, peaks below 0.41 and zero browser
errors. The existing ~967kB main-chunk advisory remains; subjective listening and
physical-device review remain open. M09 awaits review.

16 November triangle reach correction: the owner reported that three survivors
could no longer defend the side walls and explicitly required retaining the
forward player position. Triangle bats now reach the walls with 0.015-unit skin
clearance rather than a permanent 0.7-unit passage, and travel is fitted beyond
the old corner-sector cap. The 2.6-unit inset, bat widths and neutral space remain.
`docs/TRIANGLE_REACH_REVIEW.md` records desktop/phone poses from a four-to-three
morph, all-level reach coverage and mouse/touch checks. This supersedes the
permanent-lane requirement in the historical record below. M09 remains awaiting
review; physical-device and performance gates remain open. Validation passed:
559 unit tests, three native Chromium checks, `vp check`, root build and
`git diff --check`; the existing build chunk-size advisory remains.

12 November scene-Retry / triangle-gap correction: the owner rejected the visible
React retry card and clarified that the triangle bats still almost sealed the
walls. The earlier inset widened travel but its 0.015-unit fitting margin let the
bat close the gap again. Current triangle anchors are 2.6 units inward, with a
0.7-unit skin-to-wall passage at every legal bat pose. The ball diameter is 0.374;
swept-circle tests prove the lane remains passable at both travel limits for all
three seats and levels 1/50/100. The requested gap interpolates through elimination
morphs; other layouts keep their existing wall reach. The owner permitted a larger
triangle if needed. The present geometry has sufficient room with these lanes, so
the wall outline remains unchanged; matched bot samples inform the pacing review.
Watch/Retry and loss/demotion lettering now use scene meshes and neon edge shaders.
The visible React card and its CSS are removed; invisible semantic hit targets
remain consistent with the existing scene controls. Choosing Watch leaves a small
scene Retry control while simulation continues. See `docs/SCENE_RETRY_GAP_REVIEW.md`
and `docs/reviews/m09/scene-retry-gap/` for rendered comparisons, pacing samples
and validation. Local checkpoints: `2c79309` gap geometry; `779a37c` scene UI.
The December follow-up uses the same centred Retry, Back and Settings controls
from human elimination through the final result, while the bots keep playing.
Validation: clean `vp check --fix`, 445 unit tests / 71 files and 21/21 native root
browser checks. Fourteen Pages scenarios have passing coverage: 13/14 on the
selection run, then the new touch Retry check passes after correcting a test-only
assumption that changing fortress leaves Settings open. Both production build
bases pass with the existing ~966kB main-chunk advisory. Twelve authored
2/3/4/6 desktop/phone captures have no browser errors; eighteen matched bot samples
finish within 120 seconds with zero collision caps. Level-one median time moves
from 91.5s to 62.9s; this is a small bot-only sample, not a human pacing verdict.
Physical iPad/iPhone validation remains open. M09 awaits review.


12 November triangle / rally follow-up: the owner added two further TODO items.
Three-seat fortress anchors now sit 1.2 units inward from the unchanged wall tips;
physical wall fitting permits roughly 40–90% more bat travel depending on level
width. The same geometry is used when an elimination reaches three survivors.
Each active scoreless ball retains normal level speed for eight seconds, then gains
5% of base speed per second to a bounded 1.75×. A scored container hit resets that
ball and its next serve; other balls retain their own pressure. Pauses, countdown
and ready time do not advance the clock. Supply collection does not reset it.
Bots and forecasts share the rule. These explicit requests authorise the tuning
follow-up without approving the broader M06 pacing study or the M10 device gate.
See `docs/TRIANGLE_RALLY_REVIEW.md` and `docs/reviews/m09/triangle-rally/` for
comparison poses, actual rally/score samples and validation. Initial local
checkpoints: `e1daa8b` triangle clearance and `7007842` rally pressure.
Validation: clean `vp check --fix`; 439 unit tests / 70 files, unchanged replay
goldens, and maximum-pressure sixteen-ball stress in all five layouts pass.
The broad root browser run passed 58/59; the fixed-time early-loss assumption was
replaced with actual elimination observation and passes on rerun. The new rally
pause/reset check also passes: all 60 distinct root scenarios have passing coverage
across those runs. Eight final Pages-path checks pass, including complete 2–6-seat
mobile matches. Both build bases pass with the existing ~964kB main-chunk advisory.
Rendered 2/3/4/6 views and a natural rally movie/report have no browser errors;
`git diff --check` passes. Physical-device validation remains open; M09 awaits review.


12 November mobile-feedback / sixteen-ball amendment: the owner requested every
item in `TODO.md`, a sixteen-ball level 100 and an extra ball every 5–10 levels.
The live cap now unlocks every 6–7 levels; four-ball and higher challenges reach
the cap by 30 seconds of play (two-second arrivals at level 100). The renderer,
queued serves and last-striker observer support all sixteen balls. A natural
seed-one Chromium capture shows sixteen balls at 30.49 seconds with zero collision caps.

All nine TODO implementation items are delivered locally: Citadel naming;
larger safe portrait framing; spatially tracked, floor-growing wall pillars and
reusable bounded beam buffers; shorter 88–150px full-travel touch steering;
reflected floor title; mobile audio routing/gesture/interruption recovery;
longer seeded score phrases and FM bat swish; immediate Watch/Retry after human
elimination; and measured mobile render-cost reductions. Mobile retains bloom
and one floor reflection with bounded pixel ratio and no shadow/MSAA passes.
Instanced trails and stable light counts reduce allocations, draw calls and
roster/elimination shader changes. The measured six-seat mobile draw count fell
from 1,107 to 491 (56%); physical iPad/iPhone stall resolution still needs tester
confirmation. This explicit feedback request authorises these performance fixes,
but does not complete or automatically start the full M10 physical-device gate.

Current review/evidence: `docs/MOBILE_FEEDBACK_REVIEW.md` and
`docs/reviews/m09/mobile-todos/`. Validated checkpoints: `883a070` for sixteen-ball
pressure and `20df7ca` for audio/touch/early-retry. Final validation:
`vp check --fix` is clean; 422 unit tests / 68 files pass.
The broad native root browser run passed 58/59; a stale level-40 idle-survival
assumption was moved to level 10 and the final focused root rerun passed 15/15,
covering that scenario plus changed title/mobile layouts. All 59 distinct root
scenarios have passing coverage across those runs. The Pages production build
passed 26/26 selected checks. Native Chromium/WebKit frame/audio samples and
morph/pressure captures have no browser errors. Both build bases pass with the
existing ~963kB main-chunk advisory; `git diff --check` is clean. Rendering checkpoint:
`511ba4b`. M09 awaits review; M06 human pacing, M08 public verification and
M10 physical-device validation remain open.


12 November combined-difficulty amendment: the owner added ball count, pickup
count, ball speed and bat size to the saved 100-level curve, with supplies unlocked
at level 5. Round-frozen profiles now ramp from one ball, no pickups, speed 14 and
135% bat width to eight balls, seven pickups, speed 34 and 70% width. Ball and supply
unlocks alternate; speed/width interpolate and arrival intervals shorten. Physical
bat arcs, collision, wall limits, previews and blur copies stay aligned, including
morphs. Obsolete pacing controls are removed. Eight-ball waiting queues are separated
and contained. See `docs/DIFFICULTY_CURVE_REVIEW.md` for the full curve, natural
2/4/6/mobile frames, level-five pickup gate, eight-ball video, 406 unit tests,
58 native root browser checks and 12 Pages checks. Initial implementation checkpoint:
`88931f9`; queue correction: `82feaea`. M09 awaits review. Early bot-only
one-ball games can exceed the 90-second sample; human pacing/Safari validation
remain open. No push, deployment or later milestone is authorised.


12 November three-loss ladder / floor-sign amendment: the owner removed inactivity
judgment and requested one-level demotion after three losses, clear demotion feedback,
progressive bot skill and reflected level lettering rising from the arena floor.
Three consecutive losses now demote and reset; wins clear the loss streak. Version-two
progress preserves intentional demotions across reloads, with legacy migration.
Calendar weighting is removed. Accelerated wins are capped at five levels to avoid
large overshoots. Serve aim and shot/curve planning now scale alongside existing
reaction, error, forecast and speed tuning. LEVEL 01 rises, reflects and sinks on
the existing 1.5-second countdown; reduced motion remains static. See
`docs/LEVEL_LADDER_REVIEW.md` for 2/4/6/mobile frames, video, 385 unit tests,
52 native root browser checks, six Pages progression checks and bounded bot samples.
Implementation checkpoint: `72735a8`. M09 awaits review. Physical Safari and M06 human pacing/calibration remain open;
no push, deployment or later milestone is authorised.


12 November retry-level correction: the owner clarified that losing must retry the
same level played. Losses now retain that level for direct Retry and early Play
again; recorded finishing places only temper future upward calibration. Older
loss-demoted saves restore the last attempted level automatically. Inactivity
relief remains available for returning players. Validation: 372 unit tests plus
five production progression checks at root and five at the Pages path, including
a real level-two defeat, direct level-two retry, reload and old-save repair.
See `docs/FAST_PROGRESSION_BOTS_REVIEW.md` and its retry screenshot. M09 awaits
review; no push or deployment is authorised.

12 November fast-progression / bot-tactics follow-up: level-one wins now always
advance to two, every later win advances at least one level, and sustained wins
retain rapid adaptive calibration. NEXT / RETRY is available after a 0.9-second
result beat and starts the next countdown directly on the same canvas, with the
saved level, settings and input gesture preserved. Waiting still permits the full
victory-star morph. Numeric bots aim serves and returns at available pickups and
choose signed brushes through ordinary paddle/curve physics. See
`docs/FAST_PROGRESSION_BOTS_REVIEW.md` for 2/4/6/mobile captures, curved-pickup video,
370 unit tests, 49 full native root browser checks, a final progression recheck,
nine Pages-path checks and bounded bot-only samples. Level-100 bot-only endgames
remain long; the M06 human pacing gate and physical phone/Safari validation remain
open. M09 awaits review. Local implementation checkpoint: `2b74c87`. No push or
deployment is authorised.


12 November pickup/title follow-up: the owner reported repeated pickup sites,
collected containers intersecting existing health, and snapping player-count
previews. Ordinary attempts now have fresh independent pickup seeds, collection
uses free positions and maintains separation while settling, and previews morph
over 0.85 seconds on a persistent canvas with fixed menu controls. Rapid retargets,
clamped fortresses, reduced motion, unchanged selections and input/audio/effects
reset are covered. See `docs/PICKUP_TITLE_REVIEW.md` for 2/4/6/mobile frames,
production video, real varied pickup sites, measured container clearance, 357 unit
tests, 49 native root browser checks and eight Pages-path checks. M09 awaits review; no push or deployment is
authorised. Implementation checkpoint: `587dc05`.

12 November adaptive progression and supply amendment: the owner explicitly
authorised 100 saved adaptive levels, rapid calibration from recent performance,
levels moving backwards after losses/inactivity, and a level introduction before
the opening ball. The bot selector is replaced by a bounded recent-result model,
with highest-level legal prediction and saved personal results. A further authorised
rule change starts each fortress with three containers; ball hits collect landed
falling supplies for the last striker. Provisional drops run from 4 to 52 seconds,
with no new drops at/after 60 seconds. See `docs/PROGRESSION_AND_SUPPLIES_REVIEW.md`
for implementation, 2/4/6/mobile/reduced rendering, video, 348 unit tests, 45 native
production browser checks and Pages-path verification. Strong bot-only endgames
can run beyond two minutes; human loss is saved immediately and permits retry.
The broader M06 human pacing gate remains open. M09 awaits review; M10,
multiplayer and publication remain unauthorised. Local implementation checkpoint:
`66c70a0`; final corrections/evidence are recorded with this review amendment.

12 November victory-star amendment: the owner requested a visible morph when
only one player remains. The current floor/plinth/walls now become a five-point
star over 2.8 seconds while the winner's actual paddle and surviving containers
move into the centre. The board stays bright until rematch controls appear at
4.5 seconds; reduced motion shows the settled star immediately with the same
hold. Human and bot wins are supported, including a finish during an arena morph.
Final simulation/replay state remains frozen. See `docs/VICTORY_MORPH_REVIEW.md`
for 2/4/6, phone, bot and reduced captures, animation video, 321 unit tests and
native desktop/mobile production checks at root and Pages base paths. M09 awaits
owner review; M10 and publication remain unauthorised.

12 November ball presentation amendment: the owner requested stronger visual
impact and readable spin. Balls now have a 35% larger visible shell, bright core,
dark procedural rotating seams, owner-coloured aura and stronger comet tail.
Signed surface and band rotation follow actual spin; the occlusion ghost shares
the surface pose. Collision radius remains 0.187 and simulation is unchanged.
See `docs/BALL_PRESENTATION_REVIEW.md` for rendered 2/4/6, crowded/mobile/reduced
views, video and 308 unit / eleven native browser checks. Awaiting owner review;
this does not start M10 or authorise publication.

12 November opacity amendment: the owner said the simple historical bat copies
look great but are too strong. Their body/outline opacities are reduced to
20/14/9/5 percent, retaining the same history and movement. M09 awaits review.

8 December mobile framing follow-up: on touch views, the camera closes in during
the briefing and play. It fits the active capsules and central rally horizontally,
allowing wall corners at either side to leave the screen. The plinth still defines
the vertical fit. The full view returns for the title and results. Loss of an outer
capsule eases into the tighter framing. The 2/4/6-seat comparisons and emulated
Chromium and WebKit captures are in `artifacts/reviews/mobile-capsule-framing/`.
`vp check`, 922 unit tests, the production build and all six mobile browser
checks pass. Two desktop preference checks reproduce with the closer framing
disabled. Physical-device review remains open.

12 November bat-trail revision: the owner reported the shader blur still was not
working and explicitly requested a few historical renders of the bat, nothing
special. The effect now draws 2/3/4 faded copies of the full body and neon outline
on Low/Medium/High, using actual stored poses. Reduced motion disables it. The
custom smear/mask shader and its GPU-mask fixture were removed. See
`docs/PADDLE_MOTION_REVIEW.md` for native 2/4/6 captures, movement video and checks.
M09 still awaits review; gameplay and mouse input are unchanged by this revision.

12 November sound follow-up: the owner requested louder sound effects and audible,
distinct wall/paddle bounces. Dedicated low wall knocks and brighter bat pings
now use the live bus at higher levels; wall cues retain successive fast bounces.
See `docs/BOUNCE_AUDIO_REVIEW.md` for before/after auditions, a dense music mix,
307 unit tests and native audio lifecycle checks. Simulation and music volume
are unchanged. This amendment awaits review; it does not start M10.

12 November fullscreen follow-up: touch Start/Resume request document fullscreen,
menu controls allow entry/exit, and browser fullscreen exit pauses play. A relative
manifest and Apple standalone metadata support Home Screen launch where element
fullscreen is unavailable. See `docs/M09_TOUCH_REVIEW.md` for root/subpath checks,
303 unit tests, fullscreen/touch browser checks and phone-emulated captures.
Physical-device browser chrome remains unverified; M09 still awaits review.

12 November follow-up: the owner requested less mouse travel and reported an
inner-bat bloom flash without readable motion blur. Baseline mouse gain is now
25% higher. The trail uses instanced samples and masks the live bat footprint;
GPU checks confirm zero trail pixels inside it. See `docs/PADDLE_MOTION_REVIEW.md`
for 2/4/6 renders, tests and remaining visual-review limits. M09 awaits review.

12 November follow-up: the owner requested paddle motion blur and reported
inconsistent mouse control. Short arc-following exposure samples and immediate
mouse reversal from the actual bat angle are delivered for review. Raw mouse
deltas are requested with browser fallback. See `docs/PADDLE_MOTION_REVIEW.md`
for 2/4/6 renders and checks; M09 remains In progress and no push is authorised.

| ID | Stage | Reviewable deliverable | Status | Approval | Commit |
|---|---|---|---|---|---|
| M01 | **First playable** | Four-seat prototype: human + bots, physical damage, revenge serve, rematch | Approved | 11 Nov 2026: user requested continuation | 415b2df; earlier checkpoints in Git |
| M02 | Desktop core | Refine responsive controls, contact aiming, preview/slowdown experiments | Approved | 11 Nov 2026: feel good; user requested M03/M04 | 854276b |
| M03 | Desktop core | Real ball physics, swept collisions and deflections | Approved | 11 Nov 2026: user requested M05 | fe06ce3; earlier checkpoints and review docs |
| M04 | Desktop core | Harden physical damage, revenge serves, elimination and result rules | Approved | 11 Nov 2026: user requested M05 | 8fe9f47, 711d15d; review docs |
| M05 | **Solo expansion** | All 2–6-seat layouts, tuned bot difficulties, full solo validation | Approved | 11 Nov 2026: brilliant; user requested M08 | 67ddd15, b63db58, 7618c47, 80e95b8; docs/M05_REVIEW.md |
| M06 | Solo proof | Spin/ball tuning and evidence-based 2-minute escalation | Not started | — | — |
| M07 | Solo proof | Geometry-first effects, audio, readable visual cues and feel | Approved | 11 Nov 2026: “I think 7 and 8 are good.” | f729bd1, 0c84d6b, 551f559; docs/M07_REVIEW.md and docs/SCENE_PRESENTATION_REVIEW.md |
| M08 | **Desktop validation gate** | Public-ready static solo build, playtests and decision | In progress | 11 Nov 2026: local build approved; public verification outstanding | 643f704, 6727aac, 2318be7, df309ef; docs/SCENE_PRESENTATION_REVIEW.md; public verification pending; initial tester feedback recorded |
| M09 | Mobile | Touch steering, tap launch and responsive layouts | Awaiting review | 12 Nov 2026: full M09 requested; approval pending | docs/M09_TOUCH_REVIEW.md; complete emulated 2–6-seat matches; physical-device review outstanding |
| M10 | **Mobile validation gate** | Mobile GPU/performance/accessibility and real-device tests | Not started | — | — |
| M11 | Multiplayer | WebRTC host/client prototype with local/manual signalling | Not started | — | — |
| M12 | Multiplayer | Cloudflare private-room signalling, invitations and reconnect | Not started | — | — |
| M13 | Multiplayer security | Broker security primitives, limits and abuse test harness | Not started | — | — |
| M14 | **Public matchmaking** | Secure exact-size player pools, random matching and bot fallback | Not started | — | — |
| M15 | Multiplayer beta | Network fault tolerance, multi-browser load test, rollout decision | Not started | — | — |

### PHASE A — Desktop browser; human versus bots

#### M01 — First playable four-player prototype

**Implement:** Scaffold strict TypeScript with Vite+ and a procedural Three.js view, keeping simulation independent. Add the required GitHub Actions CI and Pages publishing workflows described above. Build only the four-corner square: one human, three basic bots using normal intents, one initial ball with timed additions, curved responsive paddles, contact-position aiming, walls and physically collidable health pieces per fortress (originally eight; the 12 November amendment now starts at three with supplies). Include swept collision for supported prototype speeds, visible piece destruction, return to the surviving damaged defender, tunable serve deadline, elimination, a basic winner/result and immediate rematch. Use the labelled seeded elimination-serve fallback and empty-sector wall rebounds. Add captured relative mouse/keyboard input, a gently animated 38° perspective camera, readable 3D extrusion and full-height walls, a raised base, softened floor/wall reflections, directional shadows and restrained bloom. Fill the viewport; keep diagnostics nonvisual and settings in minimal menus. Include a short conditional aim-preview toggle and an approach-slowdown toggle, initially off; keep these simple experiments. No advanced spin, other layouts, networking or elaborate polish.

**Acceptance:** One person can play and rematch complete four-player rounds without editing state. Physical hits destroy only the contacted piece; gaps cause no automatic damage; a surviving damaged defender receives the next serve; eliminated seats never receive serves; a winner ends serving. Focus loss pauses solo play and clears held inputs. Run focused geometry, collision, damage, serve and elimination tests plus typecheck/lint/build. Provide a four-seat screenshot, a short gameplay capture and a local demo. The tilted view must visibly show arena height, side faces and bloom while keeping threats readable; a technically 3D but visually flat board does not satisfy this gate. Identify the missing sketch rather than claiming reference fidelity. Validate the production asset base and inspect the CI/Pages workflow configuration; report actual remote-run/deployment evidence only when available.

**Review:** Does movement feel responsive, can returns be aimed, are destruction and revenge serves satisfying, and do gap rebounds make sense? Compare preview/slowdown settings in play. Record limitations rather than treating this as release-ready physics. **STOP: REVIEW REQUIRED — M01.**

#### M02 — Refine controls and deliberate aiming

**Implement:** Iterate on the M01 interaction from hands-on feedback. Refine captured-relative-mouse-to-arc mapping, speed caps, optional acceleration, contact-angle range, keyboard steering, click/Space/Enter launch, focus, resize and selection of any of the four seats. Compare preview only, slowdown only, both and neither; report preferences and tradeoffs, then propose defaults for review. Slowdown changes simulation identically for bots and humans; the preview is informational. Touch remains excluded.

**Acceptance:** Boundary clamps, movement limits, launch semantics and any slowdown restoration/non-stacking rules are tested. No free teleporting saves or misleading guaranteed-path preview. Demonstrate deliberate centre/edge returns. **Review:** Choose responsive feel and whether either assistance experiment earns a place. **STOP: REVIEW REQUIRED — M02.**

#### M03 — Harden ball physics and paddle contact

**Implement:** Extend the existing fixed-step swept collision system to stress speeds, corners, grazing hits, moving paddles, health-piece gaps and rebounds from behind the defence. Define deterministic impact ordering and bounded collision iterations. Add impact logs, seeded replay fixtures and frame-rate independence checks. Cover isolated single-ball fixtures and the existing timed multi-ball mode; do not add complex spin.

**Acceptance:** No tunnelling in documented stress scenarios; no physics-dependent render frame rate; repeated fixtures reproduce impact ordering; balls cannot become permanently trapped in empty fortresses. **Review:** Are rebounds predictable and readable at useful play speeds? **STOP: REVIEW REQUIRED — M03.**

#### M04 — Harden destruction, revenge serves and match rules

**Implement:** Refine physical-piece damage and destruction feedback. Test ties, simultaneous events, final-piece hits, elimination serve allocation, automatic-launch timing, result/rematch and optional spectating. Review the provisional elimination fallback explicitly. Track last-hit attribution separately if useful; it never overrides the damaged defender's next serve. Test health-zone returns and empty-sector behaviour rather than treating the defence arc as a damage boundary.

**Acceptance:** One ball damages at most one physically contacted piece before returning; misses and gaps do not destroy another piece; all serve/death/tie cases are covered; no post-victory launches. **Review:** Does losing a piece remain clear, does revenge serving preserve momentum, and what should happen after an eliminating hit? **STOP: REVIEW REQUIRED — M04.**

#### M05 — Expand the proven solo game to 2–6 seats

**Implement:** Extend arena generation to rectangle, pentagon and hexagon alongside the square. The square serves three or four defenders. Support one human in any seat and bots in the others. Refine seeded intercept/deflect bots with reaction delay and imperfect prediction. The originally delivered Beginner/Standard/Expert settings are superseded by the 12 November saved 1–100 progression amendment. Add player-count selection, basic results and developer statistics. Provide readable containers and consistent rules in every layout (currently three initial containers plus collectible supplies). Keep only essential visual polish; follow the established GitHub Pages publishing policy.
When a player dies, then the board slowly morphs to the new layout, not so quickly that it makes it impossible to defend. This way the player count is dynamic.

**Acceptance:** Play and rematch full 2/3/4/5/6-seat games locally; symmetry/rail geometry tests cover all layouts; provide 2/4/6 screenshots and gameplay capture. Bots use normal input intents and exhibit meaningful skill differences. **Major review gate:** Play ten rounds across 2/4/6. If the idea is not fun, iterate rather than continue. **STOP: REVIEW REQUIRED — M05.**

#### M06 — Curved shots, multiple balls and **pacing design gate**

**Implement:** Add measured paddle spin and bounded curving trajectories. Extend the M01 multi-ball foundations and tune the approved timed-addition direction using evidence across layouts, revenge serves and simultaneous contacts. Revalidate any approved approach slowdown and preview under multiple-ball pressure. Add a tuning interface and replay harness. Add a match-pacing section to `DOCS.md` comparing **at least three** escalation systems, test the best two, run seeded bot benchmarks by arena size, and report distribution of match length and damage. Propose (do not silently lock) a default escalation curve and anti-stall rule.

**Acceptance:** Zero-spin behaves normally; replayable fixtures hold for simultaneous balls; bot-only pacing data is clearly labelled. **Review:** Pick escalation, ball counts, spin limits and approximate 2-minute profile based on evidence. **STOP: REVIEW REQUIRED — M06.**

#### M07 — Legibility, impact and arcade character

**Implement:** Implement only the approved escalation. Polish luminous thick-edged geometric materials, useful shot-attribution marks if approved, spin trails, paddle sparks, struck-piece fracture/burst, elim/victory states and restraint under high ball density. Add *original generated/synthesised* sound cues (serve, ricochet, breach, elimination, rising tension), volume/mute and readable in-arena cues, preserving pure gameplay without an overlaid HUD. Provide Low/Medium/High effects options. No textures outside the permitted particle optimisation exception.

**Existing music work:** Build on the music summary in `DOCS.md` rather than replacing the detour prototype. Retain music mute/volume and pause/teardown handling; review its musical mix and pulse subtlety. Audio observes gameplay only; musical drops never trigger gameplay changes.

**Acceptance:** Ball and health remain trackable at 2/4/6 players; screenshots show genuine 2.5D depth; desktop feel and sound enhance rather than hide gameplay; tests still pass. **Review:** Is this visually recognisable and pleasant at speed? **STOP: REVIEW REQUIRED — M07.**

#### M08 — **Desktop browser MVP release and idea-validation gate**

**Implement:** Make a procedural 3D **CITADEL** title above the arena using the neon edge shader, −/+ total-player controls bounded to 2–6, and **START**. Keep winning in the scene with neon-shader fireworks, a resolving musical phrase and scene rematch controls; keep loss/results in the scene too. Retain compact solo settings, help, statistics and local export in Pause by explicit user choice. Colour balls/trails from the read-only last-striker observer and distinguish the default human from arena cyan. Every rival capsule needs a reliable break sound independent of wall throttling. Keep gameplay pure fullscreen canvas; any controls help or build/version information belongs in menus. Revalidate the M01 GitHub Pages workflow and asset base against the actual repository URL; verify the deployed build when repository publishing is enabled. Follow the established publishing trigger policy rather than introducing a new per-release approval prompt. Maintain the playtest section of `DOCS.md` with repeatable scripted checks, observations and optional external feedback prompts. Add Playwright desktop smoke tests and a simple local stats export.

**Acceptance:** Complete one-human-versus-five-bots match from a freshly opened desktop URL; clean startup, no console-breaking errors, no account, clear replay. Document what a few testers find confusing, actual match times and the next design changes. **Decision:** Go to mobile only if the core interaction has earned it. **STOP: REVIEW REQUIRED — M08.**

### PHASE B — Mobile touch; still one human versus bots

#### M09 — Responsive touch interaction

**Implement:** Add a touch input adapter over the identical `PlayerIntent` interface. Implement relative-drag steering, tap-to-launch (separate gesture thresholds and cancellation), optional large launch button, pointer capture and touch-specific hints. Fit the arena and menus to portrait and landscape orientations, safe areas and small screens; handle orientation changes and background/foreground transitions.

**Acceptance:** Touch gameplay does not scroll the page or confuse drags with launches; all arenas can be played with bots; layout does not crop threat areas. **Review:** Is it genuinely playable one-handed or two-handed on a phone? **STOP: REVIEW REQUIRED — M09.**

#### M10 — **Mobile performance and usability gate**

**Implement:** Profile real mobile devices, tune bloom/render target resolution, geometry instancing, pixel ratio and effects presets. Add reduced motion/flash, high contrast, accessible controls/focus and reasonable audio handling. Test Safari iOS and Chrome Android where devices are available; report anything untested rather than claiming coverage. Measure heat, battery/performance constraints, tab suspension and input latency.

**Acceptance:** Clear 2/4/6-player layouts and playable matches on the tested devices; publish measured frame times and fixes. **Decision:** Only begin networking when desktop and touch versions of the *same* offline game work. **STOP: REVIEW REQUIRED — M10.**

### PHASE C — Multiplayer and broker; last

#### M11 — WebRTC multiplayer proof without public infrastructure

**Implement:** Prototype two connected browsers first, then up to six. Use **host-authoritative** client-side physics in one browser, peer input intents and snapshot/event synchronisation over WebRTC DataChannels. Support manual copy/paste signalling or a local test-only signalling harness so no Cloudflare resource is required. Use the pure existing simulation; keep bots filling non-human seats. Add diagnostic latency, message sequence, packet loss and divergence tools.

**Acceptance:** Two real browsers see one consistent 2-minute match; six-browser automated/simulated tests exercise all seats; a hostile client cannot directly declare damage or victory. Test jitter and offline-mode regression. **Review:** Does latency compromise ball/paddle feel? **STOP: REVIEW REQUIRED — M11.**

#### M12 — Cloudflare private rooms and signalling

**Implement:** Add Cloudflare Worker API and room Durable Objects (hibernating WebSocket signalling), guest admission, short-lived session IDs, six-character invite code/URL, copy/share link, ready-up, host assignment, bot-fill option, disconnect handling and timeboxed reconnect. Use Cloudflare only for coordination and ICE signalling; no ball physics in the Worker. Keep routes compatible with GitHub Pages static hosting. Integrate configurable STUN/TURN and explicit connection failure states; do not store long-lived TURN credentials in the public bundle.

**Acceptance:** An approved deployment can create a private room; two remote users join via link and play; late/expired/invalid links fail safely; session cleanup runs; no account needed. Basic protections are present, but **no publicly discoverable matchmaking queue yet**. **Review:** Can a nontechnical invitee join without instructions? **STOP: REVIEW REQUIRED — M12.**

#### M13 — **Security foundation before exposing open matchmaking**

**Implement:** Add a security section to `DOCS.md` containing threat model, trust boundaries, data-retention policy, cost budget and incident/disable procedure. Harden broker Worker/DO endpoints with schema validation, bounded payloads, strict state-machine transitions, route-specific quotas, anonymous short-lived credentials, single-use match tickets, short expiries, idempotent join/cancel/reconnect, per-session active-queue limits, and server-side Cloudflare Turnstile validation for untrusted queue entry or suspicious reuse. Use Worker rate limits for coarse protection, plus DO-atomic limits for strict per-session/global invariants. Secure WebSocket origin checks as a defence-in-depth measure, **not** authentication. No credential or secret in client code.

**Security test cases:** automated join floods, rapid reconnects, queue churn, fake ready signals, replayed/expired tickets, forged membership/host messages, oversized or malformed SDP/ICE data, conflicting double-joins, repeated room allocations, idle sessions, high-cost requests, IPv4/IPv6 changes and many users behind one mobile NAT. Verify quotas and cleanup under concurrency. Add operational kill switches and cost monitoring.

**Acceptance:** Every public write action has an abuse policy; all privileged state changes are broker-validated; repeated attacks are bounded and observable. Test with fake clients and report limits honestly. **No public quick match until M13 is approved. STOP: REVIEW REQUIRED — M13.**

#### M14 — **Public random matchmaking by preferred player count**

**Implement:** Add **Quick Match** for exactly 2, 3, 4, 5 or 6 **total** participants. Maintain separate waiting pools per requested count; do not silently move someone from six to four. A Durable Object owns each relevant queue/shard and atomically forms a complete group, reserves seats, issues single-use match-bound connection tickets and assigns a host. Start with one queue per count; introduce region-aware pools only when population and measurements justify it (avoid fragmenting an already-small user base). Support cancellation, heartbeat/TTL, ready deadlines, early departures and reconnect. Prevent multiple open entries from one issued session. Show honest queue size/waiting feedback without exposing a player list/IP addresses.

**Bots and low-population policy:** Allow a **clearly labelled user choice** between *humans only* and *fill empty seats with bots after a configurable wait*. A six-seat match with one human and five bots is allowed only when bot fill is chosen; never imply bots are random humans. Existing local bot logic runs on the chosen match host. A bot replaces a disconnected player if permitted by match rules. Do not claim a perfect six-human match unless six real users are committed.

**Acceptance:** Six simultaneous users selecting six form one match; users selecting 2 and 4 remain in their own pools; concurrent joins/cancels never assign a user twice; expired slots release; bot-filled matches are clearly marked. Run synthetic queue and abuse/load tests before opening access. **STOP: REVIEW REQUIRED — M14.**

#### M15 — Multiplayer beta, reliability and rollout decision

**Implement:** End-to-end test real desktop/mobile combinations, 2–6 connections, mixed bots, STUN-only/TURN-required conditions, adverse latency, disconnects, sleep/wake, host disappearance, match ending, rematch and queue return. Evaluate host migration; implement it only if it is clearly less risky than transparent early termination for casual play. Simulate suspicious peers; document the **P2P host-cheating limitation** and IP privacy trade-offs. Measure broker operations, WebSocket usage, TURN egress/cost and connection failure rates. Add fault logging with minimal retained data, alerts/quotas and a tested shutdown switch. Keep solo mode functional when the broker is down.

**Acceptance:** Reproducible load/chaos reports, no orphaned queues, bounded spend, understandable failure states and a documented beta rollback procedure. Public rollout requires explicit approval, not merely passing tests. **STOP: REVIEW REQUIRED — M15.**

---

## 7. Security and privacy policy for the later broker

The matchmaking service will be an **open internet target**. Security is a condition of publishing Quick Match, not polish added later.

| Threat | Control / important limit |
|---|---|
| Scripted bot joins | Cloudflare Turnstile with mandatory **server-side** token verification when used; session quotas and risk-triggered challenges. Turnstile is not proof of a unique human. |
| Request floods | WAF/rate limits at edge; per-route/per-identity quotas. Cloudflare Worker rate-limit bindings are **approximate**, so strict invariants live in Durable Objects. |
| Sybil/fake players | Ephemeral identities, single active queue entry per session, cooldowns and bounded resource cost. Cannot guarantee one human per anonymous identity. |
| Replay/forged invites | Cryptographically random high-entropy tokens, short TTL, single-use match tickets, binding to room and admitted identity. Human-friendly room codes are **locators**, not the only authorisation secret. |
| Queue races | Server-owned state transitions and atomic seat reservation; idempotent operations, no direct client writes to internal queue state. |
| Fake matches/ready/host | Only broker chooses seats and host; channel authentication; don't trust client-supplied membership. |
| SDP/ICE abuse | Strict message types/sizes/rates; drop excess candidates, reject unknown session state, enforce handshake timeouts. |
| DoS/cost abuse | Max queue/room lifetimes, bounded WebSockets, alarms/cleanup, strict worker budget and operator kill switch. |
| Griefing/abandonment | Progressive reconnect/cooldown policies that avoid unfairly punishing flaky networks; bots may replace leavers. |
| Client-side cheating | Host has final gameplay authority; tampering cannot be fully prevented without a trusted server. No ranked/paid competitive stakes initially. |
| Privacy / IP address | P2P ICE can reveal network addresses; optional TURN-relay-only mode, short retention, no public player listing. |
| Token theft / secret leakage | HTTPS/WSS, secure cookie or carefully handled short-lived credentials, no secrets in static JS, avoid URL-logged auth secrets. |

Cloudflare documentation to check when implementing (product behaviour and plan limits can change):

- Durable Objects + hibernating WebSockets: https://developers.cloudflare.com/durable-objects/best-practices/websockets/
- Workers + Durable Objects overview: https://developers.cloudflare.com/durable-objects/
- Workers rate limiting and its approximate nature: https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
- Turnstile server validation: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- WebRTC `iceTransportPolicy: 'relay'`: https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/RTCPeerConnection
- GitHub Pages static publishing: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site

---

## 8. Testing matrix and evidence

**Every phase:** Vitest unit/property fixtures for polygon geometry, paddle limits, ball collisions, deterministic event ordering, physical health damage, revenge-serve allocation, elimination and bot decisions. Stage coverage with implemented features: M01 covers the four-player prototype; cover timed multi-ball pressure in M01 and expand to all layouts at M05; further pacing/spin work belongs to M06. Playwright desktop flows for initial play through rematch. Seeded logs and a locally replayable test scenario for regressions.

| Dimension | Minimum cases |
|---|---|
| Players / arena | 2 rectangle, 3 and 4 square, 5 pentagon, 6 hexagon |
| Human/bots | One human + 1/2/3/4/5 bots; later mixed human/bot online |
| Ball count | 1, 2, 4, 6, 8 (including simultaneous contacts) |
| Physics | Head-on, tangent, corners, max speed, wall/paddle/arc coincidence, spin off/on |
| Health | Actual struck piece, gap traversal without damage, last piece, simultaneous contacts, revenge serve, eliminating hit, pending serve recipient eliminated |
| Sessions | Ready, launch, score, elimination, finish, rematch, focus lost, restart |
| Desktop | Mouse aim/click, keyboard alternatives, resized window, reduced effects |
| Mobile (Phase B) | Tap vs drag, orientation, safe areas, pointer cancellation, app backgrounding |
| Multiplayer (Phase C) | 2–6 browsers, high RTT, loss, relay-only, host drops, reconnect, malformed intents |
| Broker (Phase C) | 2–6 separate queues, race conditions, churn, rate limits, forged credentials and bot floods |

**Gate evidence format:** `implementation summary` + `tests actually run` + `2/4/6 screenshots when relevant` + `known failures` + `what the user should try` + `REVIEW REQUIRED — Mxx`.

## 9. Explicit exclusions until later approval

No public rankings or prize competitions; no account/social system; no in-game purchases; no pay-to-win; no intricate power-ups; no elaborate cosmetics; no gamepad-first design; no team modes; no native mobile app wrapper; no arbitrary sudden-death health deletion; no central always-on physics server; no server-side replay archive; no persistent player tracking; and **no public matchmaking before both the core game and broker security have been approved**.

Potential extensions **only after validation**: campaign-like bot challenges, time-trial/solo survival, daily seeded challenge, spectator/replay links, cosmetics made from procedural geometry, community tournaments, host migration, region-aware queueing and optional relay-only privacy mode.

---

## 10. Next action

**Review M09** using [DOCS.md](DOCS.md#review-status-and-retained-evidence) and
[TODO.md](TODO.md), with [CONTRIBUTING.md](CONTRIBUTING.md) for local build/check
commands. Focus on the sixteen-ball ramp, portrait framing, wall/pillar morphs,
short touch steering, reflected title, mobile audio and immediate Retry. Re-test
Safari standalone on the reported iPad and iPhone; desktop WebKit evidence does
not close the physical-device gate. M09 awaits owner approval; do not begin M10
automatically. M08 still needs public-site verification and M06 remains unstarted.
The owner subsequently authorised committing and pushing the prepared Reddit and
documentation work on 22 November, including the configured CI upload. No public
Reddit review submission, separate manual deployment or `gh` use is authorised.
