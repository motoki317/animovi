# Architecture

For coordinate frames, see `observe` and `solverAxes` in [observation.ts](../src/lib/estimation/observation.ts). The avatar adapter uses [boneSign](../src/lib/avatar/bone-sign.ts) to write solver rotations in either VRM version.

## Library choices

| Layer | Choice | Reason |
|-------|--------|--------|
| Framework | Next.js App Router | VRM Studio, an open-source web VTubing app that this project used as a reference, uses the same stack. |
| 3D | Three.js and @pixiv/three-vrm | three-vrm loads VRM 0.x and 1.x, and Three.js is lighter than Babylon.js. |
| Tracking | @mediapipe/tasks-vision | One Holistic Landmarker returns face, pose, and hand landmarks. |
| Bone rotations | Own solver | KalidoKit's README declares it deprecated. The solver follows KalidoKit's approach: it computes bone rotations from landmark directions, without inverse kinematics. |
| State | Zustand | Its persist middleware stores the settings in `localStorage`. |

## Dependencies

- The project pins `@mediapipe/tasks-vision` to an exact version. The npm package provides the JavaScript API, and the app loads the WASM files from the CDN, so both must come from the same release. `src/lib/mediapipe/constants.ts` builds the CDN URL from the installed package version. Version 1.3.0 is the first release that runs Holistic with face blendshapes on the GPU. On 0.10.35, that combination initializes, but `detectForVideo` fails with `CalculatorGraph::Run() failed` and "No support of const" ([MediaPipe issue 5576](https://github.com/google-ai-edge/mediapipe/issues/5576)).
- Keep `@mediapipe/tasks-vision` at 1.3.0 until we verify Holistic with face blendshapes on a GPU. The [1.4.0 release notes](https://github.com/google-ai-edge/mediapipe/releases/tag/v1.4.0) mention changes to Web timestamps and WASM files but do not confirm this combination works. Chromium on our WSL test machine uses SwiftShader, a software renderer.
- TypeScript 7 has no JavaScript compiler API. Next.js 16.5 runs the TypeScript CLI (`tsc`) during `next build` by default, so `next.config.js` needs no flag for it.
- `next.config.js` disables `agentRules` and `experimental.agentUpgrade`. With either option enabled, `next dev` writes managed blocks into AGENTS.md. With `experimental.agentUpgrade` enabled, a coding agent's `next dev` or `next build` also stops at the first eligible reminder. The AGENTS.md rule already covers upgrades.
- The Docker image follows the newest Node.js LTS line (26), and `@types/node` follows the same major version.

The table compares performance before and after the 2026-12-07 upgrade (Next.js 16.5, React 19.3, three.js r187, Vitest 5, TypeScript 7, Node.js 26). It uses ten samples after a 15-second warm-up on an M4 Max, in worker mode with 1920x1080 30 fps footage and a VRM 1.0 avatar of 117K triangles.

| | Tracking | `mediapipe` stage (average) | Render |
|---|---|---|---|
| Before | 16-30 fps | 17.7-36.5 ms | 60 fps, 0.9-1.0 ms |
| After | 22-30 fps | 16.0-29.5 ms | 60 fps, 0.9-1.0 ms |

## Lighting

The sun is a fixed white directional light aimed at the avatar's bounding-box center. At yaw 0°, it sits on the default camera's side. Positive yaw moves it to the viewer's right. The lighting settings follow [VMagicMirror's Effects tab](https://malaybaku.github.io/VMagicMirror/en/docs/effects/).

The default yaw −55° and pitch 40° match the brighter side of Neromia in the author's VRChat screenshot. The author compared three sun directions at Light 1 and Ambient 0 in 1200 × 1200 screenshots of Neromia and Lesser Mokuri.

- On Neromia, −55°/40° separated the strands of hair more than −30°/45°. In a 500 × 450 crop of the bangs, face, and neck, 10,541 pixels darkened by more than 10 RGB levels on average, and none of the 22,273 pixels in the skin's lit color (248, 246, 239) darkened that much.
- At +45°/35°, the hair on the viewer's left darkened, which is the opposite of the VRChat screenshot.
- Lesser Mokuri's face looked the same in all three directions. Compared with −30°/45°, only 4 and 5 pixels in the same crop changed by more than 10 levels in the other two directions.

Sun direction has only a small effect on Neromia because her MToon materials (shading shift 0.4, shading toony 0.7) keep a surface fully lit until it faces about 96° away from the light. In a prototype, moving the sun from (1, 1, 1) to −50°/40° changed 9.5% of the pixels in the same crop by more than 10 levels.

Light defaults to 1 and Ambient to 0. Because MToon divides diffuse light by π, a slider value of 1 corresponds to a three.js intensity of π. In a 1280 × 577 screenshot of `test.vrm` with the sun at (1, 1, 1), pixel (487, 170) inside the left ear measured RGB (181, 180, 176) at directional intensity 1 and ambient intensity 0.5 in three.js units. At directional intensity π and ambient intensity 0, the same pixel measured RGB (254, 253, 251).

MToon adds emission after lighting, so emissive parts, such as glowing eyes, keep their brightness when you lower Light.

### Shadows

The Shadows slider defaults to 0.5. At 0, the sun stops casting shadows, so the renderer skips the shadow pass.

At the default sun angle, 0.5 separated Neromia's hair strands and shaded the neck without leaving dark patches on the cheeks, whereas 1 made the shadow across the bangs much darker. In the 500 × 450 face crop above, the mean drop from shadows off was 5.9 RGB levels at 0.5 and 13.0 at 1 (averaged over pixels and channels). On Lesser Mokuri, the difference was small at both strengths: 0.2 levels at 0.5 and 0.3 at 1.

The sun uses the default PCF filter in three.js, a 2048 × 2048 shadow map, a depth `bias` of −0.0001, and a `normalBias` of 0.002. Its orthographic camera covers the avatar's bounding sphere with a 10% margin at every sun angle. With both biases at 0, stripes appeared across Neromia's bangs in the close-up (camera Distance 1.6). Setting `bias` to −0.0001 and `normalBias` to 0.002 removed the stripes while keeping the shadow from the bangs on the bridge of the nose. At −0.0005 and 0.02, that shadow nearly disappeared. With the chosen values, Lesser Mokuri showed no visible stripes or detached shadows at either Distance 1.6 or the default 3.4.

On an M4 Max with Neromia, Chrome's Metal backend, a 1200 × 1200 canvas, and looping tracking footage, the performance overlay (P key) showed 60 drawing fps with shadows off and at 0.5. Five readings of the `render` stage, taken one second apart after warm-up, were 0.6, 0.7, 0.7, 0.6, 0.6 ms with shadows off and 0.8, 0.8, 0.7, 0.8, 0.8 ms at 0.5. The overlay times the CPU call to `renderer.render`.

### Ambient occlusion

Ambient occlusion defaults to 0 (off). Setting it to 0.5 adds a little more shade under the chin and where hair overlaps the face. At 0, the renderer draws directly to the canvas without allocating post-processing buffers.

To choose the GTAO radius, the author compared 0.012, 0.025, and 0.05 at strength 0.5 and thickness 0.05, with shadows and sun direction at their defaults. The table counts pixels in the 500 × 450 face and neck crop that darkened by more than 10 RGB levels on average compared with AO off.

| Radius (scene units) | Neromia | Lesser Mokuri |
|---|---:|---:|
| 0.012 | 16,108 | 16,347 |
| 0.025 | 25,860 | 23,916 |
| 0.05 | 31,634 | 29,061 |

The author chose 0.025 because it shaded the underside of Neromia's chin and separated Mokuri's bangs from the forehead without the broader band of shade at 0.05. At 0.012, shade barely reached beyond the hairline. Neromia's lit skin pixels (RGB 248, 246, 239 with AO off) darkened by just 0.29 levels on average at 0.025. Other GTAO and denoise parameters use the three.js defaults.

GTAOPass uses the avatar's color pass depth so discarded fragments stay out of the AO depth buffer.

The composer uses four MSAA samples. In a 1200 × 1200 checkerboard comparison on Neromia, all 758,471 fully transparent pixels and all 3,600 partially covered pixels kept exactly the same alpha with AO on. The output pass converts straight RGB to sRGB before premultiplying again. Converting premultiplied RGB directly produced a bright rim.

On an M4 Max with Neromia, Chrome's Metal backend, a 1200 × 1200 canvas, default shadows, and looping tracking footage, five readings of the `render` stage, taken one second apart after warm-up, were 0.8, 0.8, 0.8, 0.7, 0.8 ms with AO off and 0.9, 0.9, 0.8, 0.9, 0.9 ms at 0.5. Both paths showed 60 drawing fps. The overlay measures CPU submission time.

### lilToon emission under dim light

To choose the emission strength baked into Neromia's VRM ([docs/vrm-export.md](vrm-export.md#glowing-eyes)), the author rendered Neromia's face with lilToon in Unity. The scene had one white directional light, from (1, 1, 1), and no ambient light. In that Unity render, lilToon received the stored Emission Color (1.414) without an sRGB conversion. The table shows how much the emission adds to the iris, as the mean of R + G + B across iris pixels in linear color:

| Light | 1 | 0.5 | 0.33 | 0.2 | 0.1 | 0.05 |
|---|---|---|---|---|---|---|
| Added by lilToon's emission | 0.36 | 0.70 | 0.73 | 0.71 | 0.63 | 0.56 |

At each Light value, cheek pixels in animovi and in the Unity render differed by 1–5 sRGB levels, so animovi's Light slider matches lilToon's light level.

The VRM bakes twice lilToon's full-light emission, so its emission adds 0.71 to the iris under every light. That is within 2% of lilToon from Light 0.2 to 0.5, 13% stronger at 0.1, 27% stronger at 0.05, and twice as strong at Light 1. In a 1200 × 1200 browser screenshot at Light 0, where only emission shows, an iris pixel measured RGB (189, 147, 177), compared with (138, 107, 129) when the VRM baked the full-light level.

## Camera view

`CameraRig` in `src/lib/camera/camera-rig.ts` owns the camera that the user orbits. The settings store keeps that view as a `CameraFraming` (or `null` for the default), relative to the avatar:

- The anchor is the head position in the rest pose, and one unit is the distance from the hips to the head in the rest pose. Both come from three-vrm's `normalizedRestPose`, so tracking never moves them, and an avatar of a different size gets the same shot.
- The default framing (`DEFAULT_FRAMING`) is a head-and-chest shot: 3.4 units from a target 0.2 units above the head anchor.
- Only user input persists the view. Because `OrbitControls` fires `change` for programmatic moves as well as user input and post-drag damping, a gesture's `start` event authorizes writes until damping settles. On three.js r187, `OrbitControls` can go two frames without firing `change` while still holding a residual of about 0.006 radians, so after two quiet frames the rig turns damping off, runs `update()` to apply that residual, and then ends authorization. Sliders (**Height**, **Distance**) and **Reset view** write directly.
- Settings from before 2026-12 stored `cameraY`, `cameraZ`, and `cameraAutoFrame`. The version 1 migration drops those fields because the old auto-frame feature overwrote the camera position on every VRM load.

## Camera follow

`ViewpointFollower` (`src/lib/camera/viewpoint-follower.ts`) turns each detection's placement sample into a follow state (a dolly factor and a pan offset) relative to a neutral sample. Both hosts use `composeCamera`. The browser supplies the live orbit pose. A native host can derive it from the framing and normalized rest head chain. Orbit controls, thumbnails, and the stored framing use the base camera, so follow is never persisted.

- **Neutral.** The mean of the first 15 consecutive detections with a face whose anchor moved less than 0.02 source heights since the previous detection. The follower counts detections rather than drawn frames, because the render loop can draw one detection several times. A new stream (another camera or video, or tracking turned back on), the **Recenter (R)** button, and the R key start a new neutral capture. Switching avatars and toggling Pose or Hand tracking keep the current neutral, because the browser shares one follower across avatars.
- **Dolly.** `composeCamera` multiplies the base camera distance by the dolly factor (the neutral face scale divided by the current scale, clamped to 0.4-2.5) and clamps the result to at least the orbit's minimum distance.
- **Pan.** `composeCamera` translates the camera horizontally and vertically so that the avatar's rest head anchor appears at its base-view position plus the user's image offset. The offset is not mirrored: moving to the right in the camera image moves the avatar to the right on screen. The anchor stays within ±0.9 in normalized device coordinates, unless the base view already places it farther out.
- **Smoothing and loss.** **Position smoothing** sets the exponential time constant for pan and dolly (0–1 s, default 0.30 s). **Angle smoothing** sets the time constant for azimuth and elevation when **Moving camera** is on (0–2 s, default 0.80 s). At 0 s, the follower applies the target immediately. When no face is detected, the state holds for 1.5 s and then returns to the base view over 1 s.
- **Angle (Moving camera).** When `cameraFollow` is `position-and-angle`, the render camera also turns around the avatar by the estimated azimuth and elevation of the physical camera. `composeCamera` offsets the base camera's spherical angles by those estimates, clamps the polar angle to 0.1π-0.9π, and builds the orbit `C` from the angles it applied so the driver removes only the orbit shown on screen. Angle follow captures its own neutral, which also requires both shoulders at visibility 0.5 or more. It engages at confidence 0.6 and releases below 0.5. The follower clamps azimuth to ±60° and elevation to ±45°.

A 60 Hz fixture replay at the default settings gave these peak speeds:

| Clip | Dolly factor/s | Horizontal pan (source heights/s) | Azimuth (°/s) | Elevation (°/s) |
| --- | ---: | ---: | ---: | ---: |
| Fixed camera (`test`) | 0.154 | 0.403 | 19.9 | 7.2 |
| Moving camera (`test2`) | 0.451 | 0.495 | 25.5 | 14.1 |

In fixture replay with position smoothing at its default of 0.30 s, the dolly factor followed FaceLandmarker's depth with a p95 error of 2.66% on the fixed clip and 5.68% on the moving clip. On the fixed clip, the dolly factor stayed within 0.988-1.033 (p05-p95). In Chrome with the worker, GPU, and position smoothing at 0.15 s, the moving clip gave a dolly factor of 0.803 at 18.51 s, where the user is close to the camera, and 1.062 at 24.64 s, where the user is far. On the fixed clip from 12 s to 14 s, while the user held still, the render camera moved 0.96 mm per drawn frame (p95), and the head anchor moved 0.63 px (p95) on a 577 px tall canvas.

`shoulderCues` (`src/lib/estimation/viewpoint.ts`) estimates the angle. Elevation is the change in vertical distance from the shoulders to the face, in face-scale units, divided by 3. Azimuth comes from how much narrower the shoulders are than at the neutral, relative to the face, after a 5% allowance. World shoulder depth gives the side, and the horizontal shift between the shoulders and the face caps the angle and zeros it when the two cues disagree on the side. In fixture replay with angle smoothing at 0.4 s, the fixed clip stayed within 3.74° of azimuth and 2.44° of elevation (p95). On the moving clip, the median elevation was 25.07° at 10-11 s and the median azimuth was 20.83° at 16-18 s. At the 0.80 s default, the moving clip reached 22.16° elevation and 18.70° azimuth in the same windows. Azimuth is unreliable outside those two windows, so **Moving camera** is off by default:

- Shoulder narrowing also follows elevation. At 9-11 s of the moving clip, the camera rises with almost no sideways move, and the shoulders narrow to 0.82-0.87 of their neutral width relative to the face. Only the horizontal-shift cap keeps azimuth near 0 there.
- On the moving clip's other orbits (12.8-14.4 s and 20.3-22.4 s), the yaw of FaceLandmarker's head matrix changes by about 22°, while the azimuth estimate reads 4-12°.
- A separate measurement on the two clips found no landmark cue, alone or in a non-negative linear combination, that separates a camera orbit from a head and shoulder turn in front of a fixed camera. The best non-negative linear combination reached 1.3 times the fixed clip's p95, whereas the gates require 4 times.

Because azimuth does not come from torso yaw, the spine's yaw is about half the sum of the observed torso yaw and the applied azimuth. When an orbit appears only partly in torso yaw, the spine twists.

On the moving clip in worker mode on the GPU, the follower, camera composition, and avatar driver together took 0.10 ms per drawn frame at p95 over 1,750 frames, with a median below the browser timer's 0.1 ms resolution.

## Detection pipeline

[startPipeline](../src/lib/tracking/controller.ts) tries worker GPU, worker CPU, main-thread GPU, then main-thread CPU. It advances on initialization failure or three consecutive detection errors. Worker silence for 15 seconds, a failed frame transfer, or a worker runtime error after readiness skips to main-thread GPU. If all attempts fail, tracking displays the last reason. Failed `createImageBitmap()` calls skip a frame. Each attempt has a session ID so late results from a replaced worker are ignored. Press D for the active step and last fallback reason.

On MediaPipe 0.10.35, Holistic with face blendshapes initialized on worker GPU. The first three `detectForVideo` calls failed, and tracking resumed on worker CPU.

A camera failure prevents new tracking sessions and closes a session once it reaches video readiness. Initialization already in progress can finish its fallback attempts so the page can report a MediaPipe failure alongside the camera error.

### Cost of face blendshapes

MediaPipe 1.3.0 with face blendshapes adds 0.8-3.2 ms to the median `detectForVideo` call compared with 0.10.35 without them (across four paired runs). Most of that difference comes from the version upgrade rather than blendshapes. On 1.3.0, enabling blendshapes changed the median by -0.5 to +1.3 ms. Repeated runs of the same configuration varied by up to 2.2 ms. In the runs where FPS was recorded, the performance overlay read 17-21 fps across all three configurations.

Measured on 2026-12-07 on an M4 Max in headless Chrome 156, with 1920x1080 30 fps footage and a VRM 1.0 avatar, in the worker on the GPU with Holistic. Each run timed `detectForVideo` alone for 30 seconds after a 5-second warm-up:

| MediaPipe | Blendshapes | Runs | Median | p95 |
|---|---|---|---|---|
| 0.10.35 | Off | 4 | 21.8-24.0 ms | 39.9-43.6 ms |
| 1.3.0 | Off | 2 | 25.1-25.3 ms | 39.3-44.0 ms |
| 1.3.0 | On | 4 | 24.3-26.4 ms | 40.4-47.5 ms |

## Tracking to avatar

On either transport, [TrackingPipeline](../src/lib/tracking/pipeline.ts) calls [trackingFrameFromDetection](../src/lib/tracking/tracking-frame.ts). Each frame carries camera-space targets, gaze, raw blendshapes, and samples for camera follow. `Engine.observe` feeds each new `(epoch, seq)` to the follower. On each draw, `Engine.draw` advances follow, composes the camera, and passes its applied orbit to the avatar driver. The browser applies the result before `vrm.update`. A JavaScriptCore host can read draw results from a reusable float buffer. On the test clips, the avatar drew at 60 fps while detections arrived at 18-28 fps.

Both transports feed the same detection and observation code. The landmark types live in `tracking/detection.ts` so observation can use them independently of the worker protocol. The worker protocol wraps the pipeline's request and result types. The pipeline and the native engine share the solved frame type from `tracking/tracking-frame.ts`, and the browser frame buffer holds the latest result envelope.

### Tracking and drawing rates

By default, the app submits 10 camera frames per second to tracking and draws the avatar on every `requestAnimationFrame` callback, so drawing follows the display's refresh rate. **Tracking FPS** accepts 5–20. Unchecking **Match display refresh rate** caps drawing at 15–120 fps instead.

- **10 per second.** Detection is the expensive part of tracking. In the M4 Max measurement in [Cost of face blendshapes](#cost-of-face-blendshapes), the median `detectForVideo` call took 24–26 ms, and the previous target of 30 per second ran at 17–21 detections per second, keeping the worker busy about half the time. At 10 per second, those medians correspond to about a quarter of the worker's time (not measured directly at 10 per second). VRChat makes the same trade: IK sync sends fast-changing avatar parameters 10 times per second and interpolates float values for remote users ([Animator Parameters](https://creators.vrchat.com/avatars/animator-parameters/)).
- **20 at most.** Tracking is heavy, and the M4 Max already delivered fewer than 30 detections per second.
- **5 at least.** At 5 per second, results arrive every 200 ms, well within the driver's 0.5-second hold before a channel counts as lost. Lag and error grow at 5 per second (see the table below), so rates below 10 trade motion quality for CPU.
- The setting limits submissions only. `controller.submit` skips a frame while detection is still busy, so a slow machine delivers fewer results than the setting.
- CPU use at each rate was not measured. On the WSL machine used for this change, which has no GPU, headless Chrome kept 12.5–13.5 cores busy at 30, 20, 10, and 5 per second alike, and detection never exceeded about 5 results per second (CPU delegate, about 133 ms per call).

At 10 per second, holding each result and easing toward it causes stop-and-go motion. With the previous Smoothing default of 0.5 (`τ` = 48 ms), the avatar covers about 88% of each step within 100 ms and waits for the next result. To keep motion continuous between results, the driver predicts body rotations (see [Avatar driver](#avatar-driver)).

A replay of head and spine rotations from the two fixtures selected the method. Linearly interpolated 15 fps fixture data served as the reference motion. Tracking sampled the reference at the given rate, each result arrived 30 ms after its frame, and the avatar drew at 60 fps. Lag is the time shift that best aligns the drawn rotation with the reference. Stall is the share of frames with reference speed above 15°/s in which the avatar moved less than 30% as fast as the reference. Each range spans the four pairs of clip and channel.

| Rate | Method | Smoothing | Lag | Stall | p99 error at that lag |
|---|---|---|---|---|---|
| 30/s | Hold (previous default) | 0.5 | 75–80 ms | 1.3–3.5% | 0.9–2.0° |
| 10/s | Hold | 0.5 | 105–113 ms | 16–26% | 1.5–3.0° |
| 10/s | Hold with `τ` = 100 ms | — | 140–160 ms | 8–22% | 1.8–3.9° |
| 10/s | Two easing stages in series | 0.5 | 140–155 ms | 5–14% | 1.6–3.5° |
| 10/s | Interpolate between the last two results | 0 | 130–135 ms | 3.4–7.4% | 1.5–3.1° |
| 10/s | Predict from the last two results | 0.5 | 45–75 ms | 4.5–7.7% | 2.9–5.6° |
| 10/s | Predict from the last two results (chosen) | 0.7 | 90–98 ms | 3.0–6.9% | 1.5–3.5° |
| 20/s | Predict (chosen) | 0.7 | 75–80 ms | 0.9–3.3% | 0.9–1.6° |
| 5/s | Predict (chosen) | 0.7 | 105–140 ms | 5.4–10% | 4.1–7.5° |

Running the same head motion through `AvatarDriverCore` produced matching numbers at 10 per second and Smoothing 0.7 (lag 90–95 ms, stall 3.0–3.3%, p99 error 1.8–3.5°), compared with 75–80 ms, 1.3–2.5%, and 0.9–2.0° for the previous driver at 30 per second and Smoothing 0.5. Drawing at 30, 60, or 120 fps changed the lag by at most 15 ms.

Interpolation (which VRChat uses for remote users) moves about as continuously, but shows each result about 40 ms later than prediction. Because the performer watches their own avatar while speaking, the driver predicts instead. Prediction alone overshoots and amplifies detection noise, so the Smoothing default rose from 0.5 to 0.7 (`τ` = 94 ms, about one tracking interval at 10 per second). The replay assumes evenly spaced results and a fixed 30 ms delay, whereas real detection timing varies. The fixtures contain almost no mouth movement, so the replay does not show how lip sync behaves at 10 per second.

### iPhone face input

A native host can pass an [iFacialMocap UDP packet](https://www.ifacialmocap.com/for-developer/) to `observePhone(text, hostTimestampMs)`. `hostTimestampMs` must use the same monotonic clock as `draw`. If `observePhone` returns `false`, the engine discarded the packet without updating the face. For 500 ms after an accepted packet's timestamp, `draw` uses the phone face. After 500 ms, `draw` falls back to the latest webcam face at its original capture time, so the normal tracking-loss fade still applies. Body, hands, and camera follow always use webcam samples. The phone's head position does not move the camera.

The browser app does not receive iFacialMocap. The phone sends UDP to the computer on port 49983, and a browser cannot open a UDP socket, so it would need a relay installed on the computer. That breaks the rule that animovi works from the hosted page alone, so browser support is on hold. Native hosts, such as [vutusi](https://github.com/kataomoi-zone/vutusi), receive the UDP themselves.

### Estimators

MediaPipe does not report every quantity that the avatar and camera follow need. The Holistic landmarker has no head pose matrix ([MediaPipe issue 5268](https://github.com/google-ai-edge/mediapipe/issues/5268)), and no landmarker reports the user's position relative to the camera or the angle from which the camera sees them. The pipeline gets its estimator implementations from [the estimator registry](../src/lib/estimation/index.ts).

`src/lib/__fixtures__/test.json` and `test2.json` hold landmarks, blendshape scores, and FaceLandmarker's matrix for each frame of two local clips (15 fps). One clip has a fixed camera, and the other moves the camera around a seated user. `scripts/extract-fixtures.mjs` writes these files, keeping only the numbers in the repository and no video. The measurements below use these fixtures.

- Head pose (`landmarkBasisHeadPose`) builds a basis from the eye corners and the forehead-to-nose line, and compares it with the same basis on MediaPipe's canonical face. Against FaceLandmarker's matrix, the error was median 4.41° and p95 7.26° on the fixed clip, and median 3.94° and p95 11.84° on the moving clip. Because that meets the 5° median target, the app does not use a least-squares rigid fit.
- Placement (`faceAnchorPlacement`) anchors at landmark 168, between the eyes, and takes its scale from the distance between the outer eye corners. Its distance ratio followed the change in FaceLandmarker's depth with a p95 error of 3.51% on the fixed clip and 4.10% on the moving clip. On the fixed clip, where only the head turns, the ratio stayed within 0.981-1.040 (p05-p95).
- Viewpoint (`shoulderCues`) combines shoulder width, offset from the face, and depth. `relativeTo` uses shoulder visibility for confidence. On the fixed clip, shoulder depth changed by 0.297 (p95). During the moving clip's orbit it changed by a median of only 0.131. This makes depth alone a weak azimuth cue. See [Camera follow](#camera-follow) for the other cues and their limits.

### Avatar driver

`AvatarDriverCore` samples only the newest detection between draws and returns solver-space local rotations for the avatar’s present bones, with an optional head-front offset relative to the filtered head reading. The three-vrm adapter applies the file-version sign and writes the rotations, expressions, and gaze.

- **Smoothing.** `AvatarDriverCore` keeps the latest target for each channel and moves toward it on every drawn frame by `α = 1 - exp(-dt/τ)`. In each 1/30 s, the filter closes the fraction `max(0.1, 1 - s)` of the remaining gap, where `s` is the Smoothing setting (default 0.7), regardless of the tracking or drawing rate. Eyes and mouth close 90% of the gap in each 1/30 s (`τ` of about 14 ms). On every frame, the driver filters the camera-space targets first and computes bone rotations from the filtered values.
- **Prediction.** Between results, the webcam head, spine, upper arm, and wrist targets continue the rotation between the last two results for up to 1.5 result intervals. The driver uses the latest result as the target after that horizon, and also when the last step exceeds 45°, the two results are more than 0.5 seconds apart, the tracking source restarts, or Smoothing is 0. Gaze, blendshapes, elbows, fingers, and iPhone face input are not predicted because the fixtures gave no evidence that prediction helps them (for blinks and smiles, it raised current-time error). The stick-figure overlay's `raw` readout shows the latest result without prediction.
- **Arms.** Each arm follows only while the hand model finds that hand. The solver uses the hand wrist’s image position and the pose wrist’s depth, even if the elbow is out of view. It ignores an upper arm angled more than 60° away from the image plane toward the back, because pose depth can be unreliable.
- **Loss.** A channel counts as lost when MediaPipe stops reporting it or when the user turns it off in the settings. The driver holds the last target for 0.5 seconds and then eases it to rest over 0.5 seconds, timed with `performance.now()` against the frame's timestamp. At rest, the head and spine point straight ahead, the upper arms point 72° down, the elbows and fingers are straight, and each hand lines up with its forearm. An arm that the camera has never seen also stays at rest so the avatar does not hold it out in a T-pose.
- **Rest pose.** `AvatarDriverCore` computes arm rotations assuming the T-pose rest pose required by VRM 1.0, with the arms along ±X. Because three-vrm applies each normalized bone rotation relative to the file's rest pose, an A-pose file offsets every arm rotation toward the body. On a test rig with Lesser Mokuri's A-pose arms (upper arms 43° below horizontal), the solver and driver angled each arm 39.3° away from the landmarks, and the hands crossed the body's center. The app does not correct for a non-T-pose rest pose. The avatar export must have a T-pose rest pose ([docs/vrm-export.md](vrm-export.md)), because other VRM apps assume the same T-pose.
- **Torso.** The solver describes the torso as a heading from MediaPipe's world shoulder landmarks followed by a lean in the body frame. For the lean, it combines the image shoulder-line slope with the world shoulder-line slope, weighting the image slope by `(cos(heading) · cos(image slope))²` when the cues agree on shoulder order and using the world slope for the rest. The image slope follows the user's lean while they face the camera, but perspective adds false lean as they turn and the slope diverges near profile (in a pinhole model with the shoulders 25 cm below the line of sight at 1 m, a level user turned 45° shows about 14° of lean). The world slope stays bounded through profile, though it was less reliable facing the camera: on the recorded clips it showed less than half of one lean and the opposite sign in another window. On the fixed clip's two leans, the rendered spine lean stayed within 0.51° of the image-slope baseline. MediaPipe can report misplaced shoulders even at high visibility when the face leaves the frame, so the solver drops only the torso when camera-space lean exceeds 0.5 radians or heading reaches 90° in either direction. The spine follows half of the heading, up to 45°, and the full lean.
- **Expressions.** The three-vrm adapter (`ExpressionRouter`) discovers bound names and the lookAt type, then applies weights and eye rotations. Its core returns weights in stable preset or custom slots. Zero clears a slot and `undefined` leaves it alone. The core matches VRM expression names against MediaPipe's 52 blendshape names (Perfect Sync), one channel at a time. It falls back to a preset (`blinkLeft`, `blinkRight`, `blink`, `aa`, `ou`, or `oh`) only when the avatar has no custom expression for that channel, and when a channel is lost it resets only the expressions it set. It never sets emotion presets such as `happy`, because in the VRM 1.0 test avatar each emotion preset blocks blinks, mouth, and gaze while active (`overrideBlink`, `overrideMouth`, and `overrideLookAt` are `block`). The Avatar block of the settings panel lists what the loaded avatar supports, for example "Perfect Sync 26 · smiling blink · bone gaze".
- **Blink curve.** MediaPipe's blink score stays above zero while the eyes are open, so the router maps 0.30 to open and 0.50 to closed. Because the median left-eye score at rest was 0.247 on the fixed clip and 0.222 on the moving clip, an open point of 0.20 would keep the eyelids partly closed at rest. Each eye's score followed the opening of that eye (r = -0.95 and -0.98 on the fixed clip, -0.70 and -0.74 on the moving clip). However, the eye with the higher score was the more closed one in only 95 of 228 and 89 of 429 frames, so the clips cannot show whether winks are detected.
- **Smiling blink.** When an avatar has `EyeBlinkSmileLeft` or `EyeBlinkSmileRight` (matched case-insensitively with an optional `BlendShape.` prefix), `ExpressionRouter` splits that side's curved blink `b` between its own blink route, the custom `EyeBlink` or the `blinkLeft` or `blinkRight` preset (`b * (1 - joy)`), and the smiling blink expression (`b * joy`). A side that falls back to the combined `blink` preset is not split, because that preset closes both eyes and cannot cross-fade one. Here `joy` ramps linearly from 0 at a mean `mouthSmileLeft` and `mouthSmileRight` score of 0.3 to 1 at 0.6. `EyeSquint` suppression still uses the full `b`, and any side without `EyeBlinkSmile*` routes unchanged.

  VRM expression weights only add, so a VRM file cannot express the product of blink and smile. The router computes the split because, in a 28-second clip of the author blinking, smiling, laughing, and looking down, the router's input blink and squint scores (after the driver's smoothing) overlapped between neutral blinks and laughs, whereas the `mouthSmile` scores separated them:

  | Moment | Left blink | Right blink | Squint | Smile, left / right | Eyes in the frame |
  |---|---|---|---|---|---|
  | Neutral blinks | 0.79–0.82 | 0.65–0.72 | 0.56–0.68 | 0.02–0.05 | shut |
  | Laugh | 0.64–0.78 | 0.49–0.64 | 0.57–0.79 | 0.87–0.93 / 0.82–0.91 | shut or nearly shut |
  | Smile with eyes open | 0.22–0.25 | 0.09–0.11 | 0.32–0.42 | 0.74–0.79 / 0.59–0.64 | open |

  Closing the eyes in a laugh therefore matches the user's eyes, and only the eyelid shape needs to change. The router does not drive the `happy` preset for this: although `happy` binds the closed-eye smile `笑い` in Lesser Mokuri and Neromia, other avatars may bind mouth shapes to `happy`, and its `block` overrides switch off preset blinks, vowels, and gaze.

### Worker bundle

Turbopack bundles the worker as browser code and replaces three.js's `typeof window !== 'undefined'` check with `true`, causing the `three` entry point to throw `ReferenceError: window is not defined` when the worker starts. Code that runs in the worker therefore imports only modules under `three/src/math/`. An end-to-end test in `tests/e2e/vrm-loading.spec.ts` starts the bundled worker without a camera or the CDN and checks that the worker reports the failure.

## VRChat builds after the VRM export setup

Two steps in [docs/vrm-export.md](vrm-export.md) change the avatar's scene in Unity. To check that they leave the avatar in VRChat unchanged, the author compared Lesser Mokuri's local VRChat builds before and after each step:

- **T-pose.** Before and after setting the scene to a T-pose, with both builds in the same humanoid pose, every object stayed within 0.001 mm.
- **Skinned mesh rotation.** After setting `Body` and `Body2` to the FBX rotation (X −90), all 365 transform world positions and 17 renderer bounds matched, no vertex moved more than 0.0003 mm, and front renders differed by at most one RGB level.

## Perfect Sync export

The author's Lesser Mokuri export ([docs/perfect-sync.md](perfect-sync.md)) has 36 hand-made expressions.

- **`MouthSmileLeft` and `MouthSmileRight`.** Each binds `mouth_a` at 35. The avatar's built-in smile gesture uses `mouth_a` at 80 plus `ニコッ`, but `ニコッ` moves 14 vertices by at most 1.1 mm, which is too small to see. An earlier mapping bound `mouth_i`, which drew the smile as a flat slit. Because `JawOpen` also binds `mouth_a`, the combined `mouth_a` weight determines whether the mesh deforms cleanly: in renders, the mouth stayed clean up to a sum of 1.14 and broke at 1.40 and 1.62. At 35 per side, the sum stayed below 1.14 during the author's laugh, where the jaw score reached 0.28.
- **`MouthUpperUp` and `MouthLowerDown`.** Each side binds `vrc.v_ch` (upper teeth) or `vrc.v_dd` (lower teeth) at 25. At 50, a typical "ah" (jaw 0.7, lower lip 0.5, upper lip 0.4) left red slivers at the mouth corners. At 25, every jaw combination tested stayed clean.
- **`EyeBlinkSmileLeft` and `EyeBlinkSmileRight`.** These bind the closed-eye smile shapes `笑顔目閉じ左` and `笑顔目閉じ右`. Because the router cross-fades them with the plain closed-eye shapes `目閉じ左` and `目閉じ右`, the two pairs never add up to more than one closed eye. Stacking `笑顔目閉じ` at 0.3 on a full blink showed lid fragments.
- **Left eye-corner vertex overlap.** `ニコッ`, `ん`, `泣きそう口`, `眠い口`, and `キバ` each move one vertex at the outer corner of the left eye by 1.09 mm, the same vertex that `目閉じ左` moves. Even so, `MouthDimple` at full weight (`ニコッ` at 50 per side) showed no eyelid change in animovi.

## Left and right

Arms, hands, head, spine, gaze, and blinks follow the user's anatomical side. The avatar faces the viewer, so its left hand appears on the screen's right.

## Performance profile

Measured on 2026-02-06 on an M4 Max, with 640x480 camera input. At that time, MediaPipe and the solver ran on the main thread:

| Stage | Time per frame |
|-------|----------------|
| MediaPipe inference | About 14 ms, over 99% of the tracking time |
| Solver and TrackingBridge | Under 0.1 ms |
| Render (OrbitControls update, VRM update, and Three.js) | About 0.6 ms, with 8-10 draw calls and about 42K triangles |

Inference sometimes spiked to 40 ms and blocked the main thread, so MediaPipe and the solver moved to a Web Worker. Since the 2026-12 detection pipeline, both the worker and the main thread run `TrackingPipeline` (`src/lib/tracking/pipeline.ts`). In both transports, `TrackingPipeline` reports the `mediapipe` stage (the `detectForVideo` call and result conversion) and the `solver` stage. Before that change, the worker's `mediapipe` stage covered the round trip from `createImageBitmap()` to the result message, including the solver. The 2026-12-07 upgrade table above used that older measurement.

On the render path, the then-current `AvatarDriver.update` took at most 0.1 ms per drawn frame (the `driver` stage in the performance overlay), measured on 2026-12-08 on the same M4 Max with 1920x1080 footage and a VRM 1.0 avatar of 106K triangles.

## Perfect Sync at VRM export

The Unity add-on writes reviewed matches to NDMF VRM Exporter's editable Custom list in the editor. The exporter registers those blendshapes with Avatar Optimizer so Trace and Optimize preserves them.

The add-on writes through Unity's serialization because the exporter's types are internal. If a field it needs is missing, it stops with an error that names the exporter version.

The window tries the ARKit name first and then the Unified Expressions name that VRCFaceTracking modules use. A case-insensitive match keeps the mesh's spelling. Because the exporter binds a Custom expression's blendshape by name, the window skips any name found on multiple meshes or only on an inactive mesh. Existing Custom expressions reserve their names, including a name taken from the entry's blendshape or clip.

Only `MouthPress` and `NoseSneer` have a combined-shape fallback. VRM viewers add the morph target weights of active expressions (three-vrm adds them without a cap), so two full-weight sides would drive the shared shape to 200%. Each side therefore uses one shared clip at 50%. The add-on leaves the blink presets alone, so it changes only the list the user reviewed. animovi reads the `EyeBlink` custom expressions instead.

On Neromia with its face-tracking module, the window added 47 of the 52 expressions. The VRM exported as authored and the VRM exported with Trace and Optimize had the same 47 expressions, each with the same node, blendshape, and weight.
