# Browser testing

Test tracking with a local clip in a regular browser or with the [agent-browser](https://github.com/vercel-labs/agent-browser) CLI.

## Feed a video instead of the camera

Bring your own video and VRM. The `?footage=` parameter sends a looping video through the camera tracking pipeline.

1. Copy a video of a person to `public/`, with a name that matches `public/__perf_footage.*`. Git and Docker ignore that pattern.
2. Run `npm run dev`, open `http://localhost:3000`, and import a VRM with **Import VRM**. In agent-browser, run `agent-browser upload '[data-testid="vrm-file-input"]' <path to the .vrm file>`.
3. Open `/?footage=/<file name>`, for example `/?footage=/__perf_footage.mp4`. The app restores the last-used VRM. `/?footage=1` is short for `/?footage=/__perf_footage.webm`.

Press P for stage timings. Use the same clip for each comparison. A video without a person, such as a solid color, keeps the avatar in its rest pose, which suits screenshots on a machine without a camera.

## Check bone rotations

Press S for the stick-figure overlay. For shoulders, elbows, spine, and head, `raw` shows what the latest detection would write and `app` shows the applied rotation after smoothing. Both readouts use degrees and include the spine yaw gain and VRM-version sign correction. They converge when the pose holds still. agent-browser can read the table as page text.

## Inspect tracking and camera follow

Press D for the tracking debug overlay. Check the transport, delegate, landmarker, and last fallback reason. The overlay also shows detection counts, smoothed face blendshapes (collapsed by default), applied head and spine rotations, and raw wrist landmarks when MediaPipe detects a pose.

The first **Debug** line shows follow mode, dolly factor, pan in source heights, footage time when a clip plays, azimuth and elevation in degrees, angle confidence, and render camera position. The mode is `off`, `position`, `position-and-angle`, or `calibrating` while the follower captures a neutral sample. Use the footage time to find the matching video frame.

## Face channels the clips do not show

In a development build (`npm run dev`), set `window.animoviBlendshapes = { browInnerUp: 1 }` in the browser console to test a raised brow. The override replaces only the named scores when MediaPipe detects a face. Set `window.animoviBlendshapes = undefined` to clear it.

## Tabs stuck at about:blank

If every tab resets to `about:blank`, run `agent-browser doctor` to clear stale daemon files left by a version mismatch. If the problem persists, `agent-browser doctor --fix` can reinstall Chrome as part of its repairs.
