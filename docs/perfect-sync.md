# Perfect Sync avatars

animovi drives a VRM custom expression with each MediaPipe face blendshape score of the same name. This page explains what the VRM needs and how the author exported one from a VRChat avatar (Lesser Mokuri) with NDMF VRM Exporter.

## What the VRM needs

animovi drives a custom expression that has:

- A name matching one of the 51 ARKit face blendshapes that animovi reads from MediaPipe, such as `eyeBlinkLeft`, `jawOpen`, or `browInnerUp`. animovi ignores case and a `BlendShape.` prefix when matching names, so `EyeBlinkLeft` and `BlendShape.eyeBlinkLeft` both match.
- At least one morph target bind in that expression. animovi ignores an expression without binds.

animovi routes each channel separately, so a partial set works. When a channel has no custom expression, animovi falls back to the `blinkLeft` and `blinkRight` presets (or `blink`) for blinks, and to `aa`, `ou`, and `oh` for the mouth. Other channels, such as brows, have no preset fallback. animovi never drives emotion presets such as `happy`. When the VRM has a lookAt setup, animovi drives gaze from the iris landmarks and ignores `eyeLook*` custom expressions.

After you import the VRM, the Avatar block of the settings panel shows the result, for example "Perfect Sync 14 · bone gaze". The number counts the custom expressions that animovi drives. To try channels that your camera footage does not exercise, see [Face channels the clips do not show](browser-testing.md#face-channels-the-clips-do-not-show).

## Exporting from a VRChat avatar with NDMF VRM Exporter

NDMF VRM Exporter converts each entry in its component's `expressionCustomBlendShapes` list into a VRM custom expression and reads the morph weights from an AnimationClip. In the author's Unity project (Unity 2022.3.22f1, NDMF 1.15.1, and NDMF VRM Exporter 1.5.0), an editor script populates that list from a JSON mapping and exports the VRM in batch mode.

1. **Map ARKit names to the avatar's blend shapes.** A JSON file next to the script (`mapping.json`) maps each ARKit name to one or more blend shapes with a weight from 0 to 100. Before adding a blend shape, check whether it moves vertices that another mapped shape also moves. On Lesser Mokuri, the smile shape `ニコッ` moves vertices of the left-eye blink shape `目閉じ左`, so the mapping omits `MouthSmileLeft` and `MouthSmileRight`.
2. **Generate one clip per expression.** The script creates one AnimationClip per expression with one keyframe at time 0 for each blend shape. NDMF VRM Exporter reads only keys at time 0 or earlier, with values from 0 to 100, and finds each blend shape by name.
3. **Fill the exporter's list.** For each expression, the script sets the expression name, sets the base type to AnimationClip, assigns the clip, clears the preset and binary flags, and sets all overrides (`overrideBlink`, `overrideLookAt`, and `overrideMouth`) to none. A rerun updates existing entries instead of adding duplicates. The script then saves the assets and the scene.
4. **Export a clone.** The scene keeps the avatar root inactive, so the script instantiates an active copy named `<root name>_PerfectSync`, runs `AvatarProcessor.ProcessAvatar(clone, PlatformRegistry.PlatformProviders["com.github.hkrn.ndmf-vrm-exporter"])`, and destroys the copy. The exporter writes `Assets/NDMF VRM Exporter/<scene name>/<root name>_PerfectSync.vrm`.
5. **Verify the file.** NDMF VRM Exporter does not report validation errors, so the editor script fails unless it finds a newly written VRM 1.0 file. A Python script (`verify.py`) then reads the file and checks every bind against `mapping.json`: the expression name, the mesh node, the morph name, and the weight.

The editor script, `mapping.json`, the clips, and `verify.py` live in `Assets/Tools/AnimoviPerfectSync/Editor/` of the author's Unity project rather than this repository because that project contains the avatar's assets. Run these commands from the Unity project folder (without `-nographics`):

```bash
Unity.exe -batchmode -projectPath <project folder> -executeMethod MokuriPerfectSync.Export -logFile <log file> -quit
python3 Assets/Tools/AnimoviPerfectSync/Editor/verify.py "Assets/NDMF VRM Exporter/Mokuri/VRM_Chimodemisiki_LesserMokuri_PerfectSync.vrm"
```
