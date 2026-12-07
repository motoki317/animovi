# Browser testing

How to check animovi in a real browser with the [agent-browser](https://github.com/vercel-labs/agent-browser) CLI.

## Feed a video instead of the camera

A headless browser has no camera. The `?footage=` query parameter plays a looping video in place of the camera, and the tracking pipeline reads it like camera input. The repository contains no video and no VRM, so bring your own.

1. Copy a video of a person to `public/`, with a name that matches `public/__perf_footage.*`. Git and Docker ignore that pattern.
2. Run `npm run dev`, open http://localhost:3000, and import a VRM with the Import VRM button. In agent-browser, run `agent-browser upload '[data-testid="vrm-file-input"]' <path to the .vrm file>`.
3. Open `/?footage=/<file name>`, for example `/?footage=/__perf_footage.mp4`. The app loads the last-used VRM on startup, so the avatar from step 2 is still there. `/?footage=1` is short for `/?footage=/__perf_footage.webm`.

The same video gives the same input on every run, so the stage timings in the performance overlay (P key) are comparable between runs.

## Read rotations, not pixels

To check the avatar's pose, press S to open the stick-figure overlay. Its table lists the shoulder, elbow, spine, and head bones in degrees. For each axis, the `raw` column shows the rotation that the newest tracking result alone would write to the bone, and the `app` column shows the rotation written after smoothing. Both columns include the spine's yaw gain and the VRM-version sign correction, so they match once the avatar holds still. agent-browser can read the table as page text.

Press D to open the tracking debug overlay to see the active transport, delegate, and landmarker, as well as the fallback reason if tracking falls back. The overlay also shows detection counts, the smoothed face blendshape scores that drive the avatar's expressions (collapsed by default), the head and spine rotations written to the bones, and raw wrist landmarks when MediaPipe detects a pose.

Under the overlay's Debug header, the first line shows the camera follow state. From left to right, it lists the mode (`off`, `position`, `position-and-angle`, or `calibrating` until the required neutral is captured), the dolly factor, the pan offset in source heights, the video's current time when footage plays, the azimuth and elevation in degrees with the angle confidence, and the render camera's position. You can compare a reading with the video frame at that timestamp.

## Face channels the clips do not show

The test clips do not exercise every face channel, such as raised brows. To test missing channels in a development build (`npm run dev`), assign scores in the browser console, for example `window.animoviBlendshapes = { browInnerUp: 1 }`. On every frame where MediaPipe detects a face, these scores replace MediaPipe's scores of the same names. Set `window.animoviBlendshapes = undefined` to stop. Production builds do not contain this hook.

## Tabs stuck at about:blank

If every agent-browser tab resets to `about:blank`, the daemon version does not match the CLI. Run `agent-browser doctor`, which removes stale daemon files. If the tabs still reset, run `agent-browser doctor --fix`. It also runs destructive repairs, such as a Chrome reinstall.
