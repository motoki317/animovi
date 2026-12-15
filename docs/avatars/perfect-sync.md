# Add Perfect Sync

A Perfect Sync avatar has one expression for each face movement that the camera tracks, such as `JawOpen` or `BrowInnerUp`. animovi drives each such expression with MediaPipe's face blendshape score of the same name. If your VRChat avatar has face-tracking blendshapes, the animovi Perfect Sync Unity package adds these expressions before you export the VRM.

A pull request proposes a similar button in NDMF VRM Exporter itself ([hkrn/ndmf-vrm-exporter#184](https://github.com/hkrn/ndmf-vrm-exporter/pull/184)). If a later NDMF VRM Exporter release includes it, you can use that button instead of this package.

## Add the expressions in Unity

1. In VCC (VRChat Creator Companion), open **Settings → Packages → Add Repository** and add `https://animovi.toki317.dev/vpm.json`. Then add **animovi Perfect Sync** to the avatar's project. The package requires NDMF VRM Exporter 1.5.0 or a later 1.x version.
2. On the avatar root, open the **⋮** menu of the **VRM Export Description** component and choose **Add Perfect Sync Expressions…**.

   ![The VRM Export Description menu with Add Perfect Sync Expressions…](../images/perfect-sync-menu.png)

3. Review the 52 ARKit expression names and their matched blendshapes in the window. Uncheck any row you do not want, then press **Add N Expressions**.

   ![The review window for an avatar with face tracking: 47 to add, 5 not found](../images/perfect-sync-window.png)

4. Export the VRM by following [Export from VRChat](vrm-export.md). After you import it into animovi, the Avatar block of the settings panel shows "Perfect Sync" and the number of expressions that animovi drives.

The window matches each expression by its ARKit name, such as `JawOpen`, or by the name that VRCFaceTracking modules use, such as `EyeClosedLeft` for `EyeBlinkLeft`. Case does not matter. A greyed row shows why the window skips that expression. When the avatar has only a combined `MouthPress` or `NoseSneer`, the left and right expressions share an animation clip saved in `Assets/Perfect Sync/` at 50% weight.

### Change what was added

The added rows are ordinary Custom expressions on the **VRM Export Description** component. Edit them there:

![Custom expressions after adding](../images/perfect-sync-custom.png)

- To use a different blendshape, choose it in the row.
- To drop an expression, delete its row.
- To add expressions after you add a face-tracking module, run **Add Perfect Sync Expressions…** again. The window adds only the expressions that are still missing, so uncheck any rows you previously deleted if you do not want them back.

## Avatars without face-tracking blendshapes

If the avatar's blendshapes use other names, for example Japanese names, the window finds nothing to add. Map the expressions by hand in the same Custom list:

1. Map each ARKit name to one or more blendshapes with a weight from 0 to 100. When two expressions bind the same blendshape, such as `JawOpen` and `MouthSmileLeft` both on an open-mouth shape, their weights add up and can break the mesh at full tracking. Keep such weights low, and avoid a blendshape that moves the same vertices as another mapped blendshape.
2. Add one Custom expression per ARKit name. Set Expression Name to the ARKit name. For one blendshape at 100, set Base Type to BlendShape and choose the blendshape. Otherwise, create an AnimationClip with one key at time 0 for each blendshape at its target weight, set Base Type to AnimationClip, and assign the clip. NDMF VRM Exporter reads only keys at time 0 or earlier.

## Smiling blink

If your avatar has a closed-eye smile blendshape, such as the arched `^^` eyes of an anime-style face, add it as `EyeBlinkSmileLeft` and `EyeBlinkSmileRight`. When you laugh, your eyes often close, and without these expressions the avatar closes its eyes with its plain closed-eye shape even under a smiling mouth.

While you smile, animovi shifts each eye's closure from its own blink expression (`EyeBlinkLeft` or `EyeBlinkRight`, or the `blinkLeft` or `blinkRight` preset) to `EyeBlinkSmileLeft` or `EyeBlinkSmileRight` in proportion to the smile. The eye closes by the same amount either way. An eye that has only the combined `blink` preset keeps its plain closed eye, because that preset closes both eyes together.

These names are not ARKit names, so the **Add Perfect Sync Expressions…** window does not list them, and other VRM apps ignore them. Add them by hand as in [Avatars without face-tracking blendshapes](#avatars-without-face-tracking-blendshapes). When at least one eye can use them, the Avatar block of the settings panel shows "smiling blink".

## What the VRM needs

animovi drives a custom expression that has both:

- A name that matches one of the 51 ARKit face blendshapes that animovi reads from MediaPipe, such as `eyeBlinkLeft`, `jawOpen`, or `browInnerUp`. animovi ignores case and a `BlendShape.` prefix, so `EyeBlinkLeft` and `BlendShape.eyeBlinkLeft` both match.
- At least one morph target bind.

A partial set works, because animovi falls back channel by channel ([Face](index.md#face)). When the VRM has a lookAt setup, animovi moves the eyes from the iris landmarks and ignores `eyeLook*` custom expressions.

To try face channels that your camera does not exercise, see [Face channels the clips do not show](../development/browser-testing.md#face-channels-the-clips-do-not-show).
