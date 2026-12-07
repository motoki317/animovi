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

- The project pins `@mediapipe/tasks-vision` to an exact version because the app loads the WASM files from the CDN at `MEDIAPIPE_VERSION` in `src/lib/mediapipe/constants.ts`, and the two versions must match. It stays on 0.10.35 until face blendshapes ship with 1.3.0. On 0.10.35, Holistic with blendshapes fails on the GPU at graph start (mediapipe#5576).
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

## Left and right

The author chose to have the avatar follow the user's anatomical side for arms, hands, head, spine, gaze, and blinks. The avatar faces the viewer, so its left hand appears on the screen's right.

## Performance profile

Measured on 2026-02-06 on an M4 Max, with 640x480 camera input. At that time, MediaPipe and the solver ran on the main thread:

| Stage | Time per frame |
|-------|----------------|
| MediaPipe inference | About 14 ms, over 99% of the tracking time |
| Solver and TrackingBridge | Under 0.1 ms |
| Render (OrbitControls update, VRM update, and Three.js) | About 0.6 ms, with 8-10 draw calls and about 42K triangles |

Inference sometimes spiked to 40 ms and blocked the main thread, so MediaPipe and the solver moved to a Web Worker. In worker mode, the performance overlay's `mediapipe` stage covers the whole round trip, including the solver, so it does not compare with the first row.
