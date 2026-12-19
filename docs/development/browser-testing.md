# Browser testing

Use a local clip in a browser or [agent-browser](https://github.com/vercel-labs/agent-browser).

## Feed a video instead of the camera

1. Copy a video of a person to `public/` with a name matching `public/__perf_footage.*`. Git and Docker ignore that pattern.
2. Run `npm run dev`, open `http://localhost:3000`, and import a VRM with **Import VRM**. In agent-browser, run `agent-browser upload '[data-testid="vrm-file-input"]' <path to the .vrm file>`.
3. Open `/?footage=/<file name>`, for example `/?footage=/__perf_footage.mp4`. The app restores the last-used VRM. `/?footage=1` is short for `/?footage=/__perf_footage.webm`.

Reuse the same clip for comparisons. For rest-pose screenshots, use a solid-color clip.

## Read the debug view

Press **D**. [Check GPU load](../settings.md#debug-view) while the clip loops.

- **Dropped poses:** Compare **results/s** with **new poses drawn/s**. Check **replaced before draw/s** for overwritten results.
- **Lag:** Compare **Request to result** with **Pose age at draw** to spot delays after tracking. **GPU render** only measures while the debug view is open.
- **Wrong pose:** Use the footage time to match a frame. Open **Pose: raw vs applied** and drag to rotate. Hold still to compare `raw` with the smoothed `app` angles.
- **Face:** Expand **Blendshapes** to check the smoothed scores.

## Face channels the clips do not show

With a face in view during `npm run dev`, run `window.animoviBlendshapes = { browInnerUp: 1 }` in the dev console to raise the brows. Clear it with `window.animoviBlendshapes = undefined`.

## Tabs stuck at about:blank

Run `agent-browser doctor`. If tabs still reset, run `agent-browser doctor --fix`. This command may reinstall Chrome.
