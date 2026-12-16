# Browser testing

Test tracking with a local clip in a regular browser or with the [agent-browser](https://github.com/vercel-labs/agent-browser) CLI.

## Feed a video instead of the camera

Bring your own video and VRM. The `?footage=` parameter sends a looping video through the camera tracking pipeline.

1. Copy a video of a person to `public/`, with a name that matches `public/__perf_footage.*`. Git and Docker ignore that pattern.
2. Run `npm run dev`, open `http://localhost:3000`, and import a VRM with **Import VRM**. In agent-browser, run `agent-browser upload '[data-testid="vrm-file-input"]' <path to the .vrm file>`.
3. Open `/?footage=/<file name>`, for example `/?footage=/__perf_footage.mp4`. The app restores the last-used VRM. `/?footage=1` is short for `/?footage=/__perf_footage.webm`.

Press D to see stage timings. Use the same clip for each comparison. A video without a person, such as a solid color, keeps the avatar in its rest pose, which suits screenshots on a machine without a camera.

## Read the debug view

Press D to show or hide the debug view. From top to bottom, it shows the following:

- Tracking status: the pipeline state, the transport, delegate, and landmarker in use, the last fallback reason, and a dot for each of face, pose, and hands that is green while MediaPipe detects it.
- Timings for tracking and drawing. Each bar is a stage's average time over the last 60 samples, and the thin tick after it is the maximum. The dashed line is the frame budget, 1000 / target fps milliseconds, so the 10 fps tracking default gets 100 ms. A bar turns red when it exceeds the budget, and the **frame** bar only when it exceeds the budget by more than 10%, because frame intervals scatter around the target. While **Match display refresh rate** is on, the budget is the shortest interval between drawn frames, capped at 16.7 ms. If the display or an OBS browser source runs below 60 fps, uncheck it and set **Drawing FPS** to that rate so that the budget matches. The **frame** bar is the actual interval between frames. The **CPU** rows time JavaScript on the main thread, and **GPU render** times the GPU work of drawing with `EXT_disjoint_timer_query_webgl2`. Where the browser lacks that extension, the GPU row stays hatched. A long **frame** bar with short CPU bars then points to the GPU.
- Camera follow: follow mode, dolly factor, pan in source heights, footage time when a clip plays, azimuth and elevation in degrees, angle confidence, and render camera position. The mode is `off`, `position`, `position-and-angle`, or `calibrating` while the follower captures a neutral sample. Use the footage time to find the matching video frame.
- **Pose: raw vs applied**, collapsed by default: two stick figures, the raw MediaPipe landmarks and the VRM bones. Drag to rotate them. For shoulders, elbows, spine, and head, `raw` shows what the latest detection would write and `app` shows the applied rotation after smoothing. Both readouts use degrees and include the spine yaw gain and VRM-version sign correction. They converge when the pose holds still. agent-browser can read the table as page text.
- **Blendshapes**, collapsed by default: the smoothed face blendshape scores as bars.

## Face channels the clips do not show

In a development build (`npm run dev`), set `window.animoviBlendshapes = { browInnerUp: 1 }` in the browser console to test a raised brow. The override replaces only the named scores when MediaPipe detects a face. Set `window.animoviBlendshapes = undefined` to clear it.

## Tabs stuck at about:blank

If every tab resets to `about:blank`, run `agent-browser doctor` to clear stale daemon files left by a version mismatch. If the problem persists, `agent-browser doctor --fix` can reinstall Chrome as part of its repairs.
