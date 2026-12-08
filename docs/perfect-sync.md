# Perfect Sync avatars

animovi drives a VRM custom expression with each MediaPipe face blendshape score of the same name. This page explains what the VRM needs and how the author exported one from a VRChat avatar (Lesser Mokuri) with NDMF VRM Exporter.

## What the VRM needs

For animovi to drive a custom expression, the expression must have both:

- A name matching one of the 51 ARKit face blendshapes that animovi reads from MediaPipe, such as `eyeBlinkLeft`, `jawOpen`, or `browInnerUp`. animovi ignores case and a `BlendShape.` prefix when matching names, so `EyeBlinkLeft` and `BlendShape.eyeBlinkLeft` both match.
- At least one morph target bind in that expression. animovi ignores an expression without binds.

animovi routes each channel separately, so a partial set works. When a channel has no custom expression, animovi falls back to the `blinkLeft` and `blinkRight` presets (or `blink`) for blinks, and to `aa`, `ou`, and `oh` for the mouth. Other channels, such as brows, have no preset fallback. animovi never drives emotion presets such as `happy`. When the VRM has a lookAt setup, animovi drives gaze from the iris landmarks and ignores `eyeLook*` custom expressions.

After you import the VRM, the Avatar block of the settings panel shows the result, for example "Perfect Sync 14 · bone gaze". The number counts the custom expressions that animovi drives. To try channels that your camera footage does not exercise, see [Face channels the clips do not show](browser-testing.md#face-channels-the-clips-do-not-show).

## Adding the expressions with NDMF VRM Exporter

The author adds Lesser Mokuri's Perfect Sync expressions in the Custom expression list of NDMF VRM Exporter's VRM Export Description component. For the rest of the export setup, see [docs/vrm-export.md](vrm-export.md).

1. **Map ARKit names to the avatar's blend shapes.** Map each ARKit name to one or more blend shapes with a weight from 0 to 100. Before adding a blend shape, check whether it moves any of the same vertices as another mapped blend shape. Because of a vertex overlap, [the Lesser Mokuri export](architecture.md#perfect-sync-export) omits `MouthSmileLeft` and `MouthSmileRight`.
2. **Make one AnimationClip per expression.** Give each clip one key at time 0 for each blend shape, with the weight as its value. NDMF VRM Exporter reads only keys at time 0 or earlier, and it finds each blend shape by name anywhere in the avatar.
3. **Add one Custom expression per clip.** Set Expression Name to the ARKit name, set Base Type to AnimationClip, and assign the clip. Leave the preset and Binary Transition options off, and set the blink, look-at, and mouth overrides to None.

Lesser Mokuri's 14 clips live in `Assets/AnimoviPerfectSync/` of the author's Unity project rather than in this repository, because that project contains the avatar's assets.
