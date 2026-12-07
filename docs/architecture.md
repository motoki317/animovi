# Architecture

The code documents the coordinate frames and the sign of each angle. Start at `toSolverSpace` in `src/lib/solver/pose-solver.ts` and at the `boneSign` field of `TrackingBridge` in `src/lib/vrm/tracking-bridge.ts`.

## Library choices

| Layer | Choice | Reason |
|-------|--------|--------|
| Framework | Next.js App Router | VRM Studio, an open-source web VTubing app that this project used as a reference, uses the same stack. |
| 3D | Three.js and @pixiv/three-vrm | three-vrm loads VRM 0.x and 1.x, and Three.js is lighter than Babylon.js. |
| Tracking | @mediapipe/tasks-vision | One Holistic Landmarker returns face, pose, and hand landmarks. |
| Bone rotations | Own solver | KalidoKit's README declares it deprecated. The solver follows KalidoKit's approach: it computes bone rotations from landmark directions, without inverse kinematics. |
| State | Zustand | Its persist middleware stores the settings in `localStorage`. |

## Dependencies

AGENTS.md asks every change to start by upgrading dependencies. These choices need context that the code does not give:

- The project pins `@mediapipe/tasks-vision` to an exact version. The npm package provides the JavaScript API, and the app loads the WASM files from the CDN, so both must come from the same release. `src/lib/mediapipe/constants.ts` builds the CDN URL from the installed package version. Version 1.3.0 is the first release that runs Holistic with face blendshapes on the GPU. On 0.10.35, that combination initializes, but `detectForVideo` fails with `CalculatorGraph::Run() failed` and "No support of const" (mediapipe#5576).
- TypeScript 7 has no JavaScript compiler API. Next.js 16.5 runs the TypeScript CLI (`tsc`) during `next build` by default, so `next.config.js` needs no flag for it.
- `next.config.js` disables `agentRules` and `experimental.agentUpgrade`. With either option enabled, `next dev` writes managed blocks into AGENTS.md. With `experimental.agentUpgrade` enabled, a coding agent's `next dev` or `next build` also stops at the first eligible reminder. The AGENTS.md rule already covers upgrades.
- The Docker image follows the newest Node.js LTS line (26), and `@types/node` follows the same major version.

The 2026-12-07 upgrade (Next.js 16.5, React 19.3, three.js r187, Vitest 5, TypeScript 7, Node.js 26) did not change tracking or render performance. Measured on an M4 Max in worker mode with 1920x1080 30 fps footage and a VRM 1.0 avatar of 117K triangles, sampled ten times after a 15-second warm-up:

| | Tracking | `mediapipe` stage (average) | Render |
|---|---|---|---|
| Before | 16-30 fps | 17.7-36.5 ms | 60 fps, 0.9-1.0 ms |
| After | 22-30 fps | 16.0-29.5 ms | 60 fps, 0.9-1.0 ms |

## Camera view

`CameraRig` in `src/lib/camera/camera-rig.ts` owns the camera that the user orbits. The settings store keeps that view as a `CameraFraming` (or `null` for the default), relative to the avatar:

- The anchor is the head position in the rest pose, and one unit is the distance from the hips to the head in the rest pose. Both come from three-vrm's `normalizedRestPose`, so tracking never moves them, and an avatar of a different size gets the same shot.
- The default framing (`DEFAULT_FRAMING`) is a head-and-chest shot: 3.4 units from a target 0.2 units above the head anchor.
- Only user input persists the view. Because `OrbitControls` fires `change` for programmatic moves as well as user input and post-drag damping, a gesture's `start` event authorizes writes until damping settles. On three.js r187, `OrbitControls` can go two frames without firing `change` while still holding a residual of about 0.006 radians, so after two quiet frames the rig turns damping off, runs `update()` to apply that residual, and then ends authorization. Sliders (**Height**, **Distance**) and **Reset view** write directly.
- Settings from before 2026-12 stored `cameraY`, `cameraZ`, and `cameraAutoFrame`. The version 1 migration drops those fields because the old auto-frame feature overwrote the camera position on every VRM load.

## Detection pipeline

`startPipeline` in `src/lib/tracking/controller.ts` starts MediaPipe in a Web Worker on the GPU. If that step fails, the controller falls back through the remaining steps in order: worker on CPU, main thread on GPU, and main thread on CPU. The controller moves to the next step when initialization fails or `detectForVideo` throws three times in a row. When the worker sends nothing for 15 seconds, or fails after it is ready, the controller moves straight to the main thread on GPU. If all four steps fail, tracking stops and displays the last reason. If `createImageBitmap()` fails to capture a frame, the controller skips that frame without counting it as a failure. The tracking debug overlay (D key) shows the current step and the reason for the last fallback.

Some GPU failures appear only after initialization. On MediaPipe 0.10.35, Holistic with face blendshapes initialized in the worker on the GPU, but the first three `detectForVideo` calls failed. The third failure moved tracking to the worker on the CPU, where tracking continued.

Each attempt starts a new session, and the controller ignores results from older sessions, so a late result from a replaced worker never reaches the avatar.

### Cost of face blendshapes

MediaPipe 1.3.0 with face blendshapes adds 0.8-3.2 ms to the median `detectForVideo` call compared with 0.10.35 without them (across four paired runs). Most of that difference comes from the version upgrade rather than blendshapes. On 1.3.0, enabling blendshapes changed the median by -0.5 to +1.3 ms. Repeated runs of the same configuration varied by up to 2.2 ms. In the runs where FPS was recorded, the performance overlay read 17-21 fps across all three configurations.

Measured on 2026-12-07 on an M4 Max in headless Chrome 156, with 1920x1080 30 fps footage and a VRM 1.0 avatar, in the worker on the GPU with Holistic. Each run timed `detectForVideo` alone for 30 seconds after a 5-second warm-up:

| MediaPipe | Blendshapes | Runs | Median | p95 |
|---|---|---|---|---|
| 0.10.35 | Off | 4 | 21.8-24.0 ms | 39.9-43.6 ms |
| 1.3.0 | Off | 2 | 25.1-25.3 ms | 39.3-44.0 ms |
| 1.3.0 | On | 4 | 24.3-26.4 ms | 40.4-47.5 ms |

## Left and right

The author chose to have the avatar follow the user's anatomical side for arms, hands, head, spine, gaze, and blinks. The avatar faces the viewer, so its left hand appears on the screen's right.

## Performance profile

Measured on 2026-02-06 on an M4 Max, with 640x480 camera input. At that time, MediaPipe and the solver ran on the main thread:

| Stage | Time per frame |
|-------|----------------|
| MediaPipe inference | About 14 ms, over 99% of the tracking time |
| Solver and TrackingBridge | Under 0.1 ms |
| Render (OrbitControls update, VRM update, and Three.js) | About 0.6 ms, with 8-10 draw calls and about 42K triangles |

Inference sometimes spiked to 40 ms and blocked the main thread, so MediaPipe and the solver moved to a Web Worker. Since the 2026-12 detection pipeline, both the worker and the main thread run `TrackingPipeline` (`src/lib/tracking/pipeline.ts`). In both transports, `TrackingPipeline` reports the `mediapipe` stage (the `detectForVideo` call and result conversion) and the `solver` stage. Before that change, the worker's `mediapipe` stage covered the round trip from `createImageBitmap()` to the result message, including the solver. The 2026-12-07 upgrade table above used that older measurement.
