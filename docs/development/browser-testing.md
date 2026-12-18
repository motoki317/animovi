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
- Compare each FPS setting (**target**) with the last second. **requests/s** counts accepted requests, **results/s** replies, and **draws/s** submitted draws, not thumbnails or displayed frames. If GPU synchronization fails, animovi limits drawing to 15 FPS.
- **new poses drawn/s** counts each result only on its first draw. If it stays below **results/s**, check **replaced before draw/s** for results overwritten before use.
- Each reply gives **Request to result** (from the request tick) and **Result gap** (since the previous reply). Each draw gives **Pose age at draw** from the same request tick. Each row shows the latest time and **p95** (95th percentile) of up to 60 samples.
- **Tracking skips/s** counts ticks missed while tracking is **busy** or has **no image**. **Draw skips/s** includes ticks before the next draw is due (**cap**) or while the previous draw is unfinished (**GPU busy**).
- Tracking and drawing times. Each bar shows the average of the last 60 samples. The thin tick marks the maximum.
  - **frame** shows how long it takes to process one frame, excluding the wait for the next one. **Tracking** measures from the start of MediaPipe detection to the end of the solver. **Drawing** measures the main thread’s work for one draw, including submitting commands to the GPU.
  - The dashed line marks the frame budget (`1000 / target fps` milliseconds). At the default tracking rate of 10 fps, the budget is 100 ms. A bar turns red when its average exceeds the budget.
  - With **Match display refresh rate** on, the drawing budget uses the shortest of the last 60 animation intervals, including skipped draws, up to 16.7 ms.
  - **CPU** rows measure main-thread JavaScript. **GPU render** measures GPU time only with the debug view open. Hatching on **GPU render** means no sample in the last second, for example if `EXT_disjoint_timer_query_webgl2` is unavailable.
- Camera follow: follow mode, dolly factor, pan in source heights, footage time when a clip plays, azimuth and elevation in degrees, angle confidence, and render camera position. The mode is `off`, `position`, `position-and-angle`, or `calibrating` while the follower captures a neutral sample. Use the footage time to find the matching video frame.
- **Pose: raw vs applied**, collapsed by default: two stick figures, the raw MediaPipe landmarks and the VRM bones. Drag to rotate them. For shoulders, elbows, spine, and head, `raw` shows what the latest detection would write and `app` shows the applied rotation after smoothing. Both readouts use degrees and include the spine yaw gain and VRM-version sign correction. They converge when the pose holds still. agent-browser can read the table as page text.
- **Blendshapes**, collapsed by default: the smoothed face blendshape scores as bars.

## Face channels the clips do not show

In a development build (`npm run dev`), set `window.animoviBlendshapes = { browInnerUp: 1 }` in the browser console to test a raised brow. The override replaces only the named scores when MediaPipe detects a face. Set `window.animoviBlendshapes = undefined` to clear it.

## Tabs stuck at about:blank

If every tab resets to `about:blank`, run `agent-browser doctor` to clear stale daemon files left by a version mismatch. If the problem persists, `agent-browser doctor --fix` can reinstall Chrome as part of its repairs.
