# Architecture

animovi turns each camera frame into landmarks, the landmarks into bone rotations, and the rotations into a drawn avatar. This page explains why each stage sits where it does. The reason for a specific constant or workaround is in a comment next to it in the code.

```
Main thread                                    Web Worker
───────────                                    ──────────
<video> (camera)
   │ createImageBitmap()
   └──────────── postMessage ─────────────────► MediaPipe Holistic Landmarker
                                                   │ landmarks and face blendshapes
                                                   ▼
                                                estimators and solvers:
                                                camera-space targets (TrackingFrame)
Engine.observe      ◄──── postMessage ────────────┘
   │ latest tracking targets
   ▼
AvatarScene render loop (Three.js + three-vrm), on every drawn frame:
   Engine.draw: camera follow, smoothing, bone rotations, and expressions
   vrm.update(), then render
```

## Detection runs in a worker

MediaPipe inference takes almost all of the tracking time and sometimes spikes to 40 ms, which would stall drawing on the main thread. Detection and the solvers therefore run in a Web Worker. When the GPU fails, [startPipeline](https://github.com/motoki317/animovi/blob/main/src/lib/tracking/controller.ts) falls back to the worker on the CPU, then to the main thread (GPU, then CPU). When the worker itself fails, it skips directly to the main thread, so tracking keeps working on any browser. Press D to see the active path and the last fallback reason.

## Landmarks become rotations without inverse kinematics

One Holistic Landmarker returns face, pose, and hand landmarks for the same frame. animovi's own solver turns landmark directions into bone rotations without inverse kinematics, following KalidoKit's approach, because KalidoKit itself is deprecated. MediaPipe does not report a head pose for Holistic or where the camera sees you from, so [estimators](https://github.com/motoki317/animovi/blob/main/src/lib/estimation/index.ts) derive head pose, placement, and viewpoint from the landmarks.

## The engine is shared with native hosts

`Engine.observe` takes each detection, and `Engine.draw` runs once per drawn frame to advance camera follow, smoothing with prediction, bone rotations, and expressions ([Design](../design.md#track-10-times-a-second-draw-at-full-rate) explains the 10 detections per second). The engine also runs outside the browser, so a native host such as [vutusi](https://github.com/kataomoi-zone/vutusi) runs the same code and can also feed iPhone face data from iFacialMocap through `observePhone`. The browser app does not receive iFacialMocap, because a browser cannot receive UDP ([Design](../design.md#everything-runs-in-the-page)).

## The avatar follows the VRM spec

The driver assumes the T-pose rest pose that VRM 1.0 requires, because other VRM apps assume it too. It does not correct other rest poses, so the VRM export must use a T-pose ([Rest pose](../avatars/index.md#rest-pose)). For each face channel, it drives the matching Perfect Sync expression, or a standard preset when none exists. It never drives an emotion preset such as `happy`, because `block` overrides switch off blinks, mouth, and gaze. VRM expression weights only add, so the router itself splits a blink between the plain and smiling closed eyes ([Smiling blink](../avatars/perfect-sync.md#smiling-blink)).

## Dependencies

| Layer | Choice | Reason |
|-------|--------|--------|
| Framework | Next.js App Router | VRM Studio, the open-source web VTubing app that animovi used as a reference, uses the same stack. |
| 3D | Three.js and @pixiv/three-vrm | three-vrm loads VRM 0.x and 1.x, and Three.js is lighter than Babylon.js. |
| Tracking | @mediapipe/tasks-vision | One Holistic Landmarker returns face, pose, and hand landmarks. |
| State | Zustand | Its persist middleware keeps settings in `localStorage`. |

`@mediapipe/tasks-vision` stays at 1.3.0, the first release that runs Holistic with face blendshapes on the GPU, until we verify a newer release on a GPU. The app loads the WASM files from a CDN at the installed package's version, so the project pins the package to an exact version.
