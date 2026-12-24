# Add Perfect Sync

Add expressions in Unity before exporting your VRM. Requires NDMF VRM Exporter 1.5.0 or later in the 1.x series.

## Add the expressions in Unity

1. In VRChat Creator Companion, open **Settings → Packages → Add Repository**. Add `https://animovi.toki317.dev/vpm.json`, then add **animovi Perfect Sync** to your avatar project.
2. On the avatar root, choose **VRM Export Description → ⋮ → Add Perfect Sync Expressions…**.

   ![The VRM Export Description menu with Add Perfect Sync Expressions…](../images/perfect-sync-menu.png)

3. Check the matches, uncheck unwanted rows and click **Add N Expressions**.

   ![The review window for an avatar with face tracking: 47 to add, 5 not found](../images/perfect-sync-window.png)

4. [Export the VRM](vrm-export.md), import it into animovi and check **Avatar → Perfect Sync** for the count.

### Change what was added

In **VRM Export Description → Custom**, choose another blendshape or delete a row.

![Custom expressions after adding](../images/perfect-sync-custom.png)

After adding a face-tracking module, run **Add Perfect Sync Expressions…** again. Uncheck deleted rows to keep them out.

## Avatars without face-tracking blendshapes

For unmatched names, map expressions manually in **Custom**.

1. Choose blendshapes and weights (0–100) for each ARKit name. Keep shared weights low: they add up and can distort the mesh. Avoid moving the same vertices twice.
2. Add one **Custom** expression per ARKit name. Use that name for **Expression Name**. Set **Base Type**:
   - **BlendShape** for a single shape at 100. Select the shape.
   - **AnimationClip** otherwise. Assign a clip with each weight keyed at time 0. The exporter ignores later keys.

## Smiling blink

[Manually add](#avatars-without-face-tracking-blendshapes) the closed-eye smile as `EyeBlinkSmileLeft` and `EyeBlinkSmileRight`. The automatic list omits them.

Each eye needs its own blink expression (`EyeBlinkLeft` and `EyeBlinkRight`, or `blinkLeft` and `blinkRight`). The combined `blink` preset alone won’t work.

Check **Avatar** for **smiling blink**. It appears when at least one eye is ready.

## What the VRM needs

A partial set works. For each expression:

- Use an ARKit name such as `jawOpen`. Case and the `BlendShape.` prefix do not matter.
- Bind at least one morph target.

`eyeLook*` expressions move the eyes only if the VRM’s `lookAt` has neither eye bones nor look expressions (`lookLeft` and so on) to use.
