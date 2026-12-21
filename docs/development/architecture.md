# Architecture

animovi turns each camera frame into landmarks, the landmarks into bone rotations, and the rotations into a drawn avatar. This page explains why each stage sits where it does and which constraints to keep when you change the code. The reason for a specific constant or workaround is in a comment next to it in the code.

```
Main thread                          Web Worker
───────────                          ──────────
<video> (camera)
   │ createImageBitmap()
   └────────── postMessage ────────► MediaPipe Holistic Landmarker
                                       │ landmarks and face blendshapes
                                       ▼
                                     estimators and solvers:
                                     camera-space targets (TrackingFrame)
Engine.observe ◄── postMessage ────────┘
   │ latest tracking targets
   ▼
AvatarScene render loop (Three.js + three-vrm), on every drawn frame:
   Engine.draw: camera follow, smoothing, bone rotations, and expressions
   vrm.update(), then render
```

## Detection runs in a worker

Detection and the solvers run in a Web Worker, because MediaPipe inference takes almost all of the tracking time and can spike to 40 ms, which would stall drawing on the main thread. When the GPU fails, [startPipeline](https://github.com/motoki317/animovi/blob/main/src/lib/tracking/controller.ts) falls back to the worker on the CPU, then to the main thread (GPU, then CPU). When the worker itself fails, `startPipeline` skips directly to the main thread. Tracking thus keeps working on a browser where the worker or the GPU fails. Press D to see the active path and the last fallback reason.

## Why tracking goes first

Rendering can tie up the GPU that tracking needs. On each display tick, animovi tries tracking before drawing. It submits only the latest image after the previous request finishes, because queueing images makes the avatar follow old movements.

While the GPU finishes the previous draw, a WebGL fence lets animovi skip drawing without blocking tracking.

## Landmarks become rotations

MediaPipe Holistic returns landmarks without a head pose or camera viewpoint, so [estimators](https://github.com/motoki317/animovi/blob/main/src/lib/estimation/index.ts) derive head pose, placement, and viewpoint from the landmarks.

Arms use inverse kinematics, because MediaPipe can exaggerate wrist depth enough to make a raised hand point at the camera. Inverse kinematics places the wrist where it appears in the image, within the reach of the avatar's own arm. It runs in the engine rather than in the worker, because it needs the loaded avatar's arm lengths.

## The engine is shared with native hosts

`Engine.observe` takes each detection (10 per second by default, as [Design](../design.md#track-10-times-a-second-draw-at-full-rate) explains), and `Engine.draw` runs once per drawn frame to advance camera follow, smoothing, bone rotations, and expressions. The engine also runs outside the browser, so a native host such as [vutusi](https://github.com/kataomoi-zone/vutusi) runs the same code and can also feed iPhone face data from iFacialMocap through `observePhone`. The browser app cannot receive iFacialMocap ([Design](../design.md#everything-runs-in-the-page)).

## The avatar follows the VRM spec

The driver assumes the T-pose rest pose that VRM 1.0 requires, as other VRM apps do, and leaves other rest poses uncorrected ([Rest pose](../avatars/index.md#rest-pose)). VRM expression weights only add, so the expression router itself splits each blink between the plain and smiling closed eyes ([Smiling blink](../avatars/perfect-sync.md#smiling-blink)).

## Dependencies

| Layer | Choice | Reason |
|-------|--------|--------|
| Framework | Next.js App Router | VRM Studio, the open-source web VTubing app that animovi used as a reference, uses the same stack. |
| 3D | Three.js and @pixiv/three-vrm | three-vrm loads VRM 0.x and 1.x, and Three.js is lighter than Babylon.js. |
| Tracking | @mediapipe/tasks-vision | One Holistic Landmarker returns face, pose, and hand landmarks. |
| State | Zustand | Its persist middleware keeps settings in `localStorage`. |

Before upgrading `@mediapipe/tasks-vision` beyond 1.5.0, verify that Holistic returns face blendshapes on the GPU. The app loads the WASM files from a CDN at the installed package's version, so `package.json` pins the exact version.

Three.js stays on 0.187.0 because [0.188.0 removed `GTAOPass`](https://github.com/mrdoob/three.js/pull/36077), which animovi uses for ambient occlusion.
