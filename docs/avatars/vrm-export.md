# Export from VRChat

Export your VRChat avatar as VRM 1.0 with [NDMF VRM Exporter](https://github.com/hkrn/ndmf-vrm-exporter). The exported VRM keeps the toon shading, glowing parts, and PhysBones of lilToon avatars, and your avatar stays the same in VRChat.

## Export

1. In VRChat Creator Companion, open **Settings → Packages → Add Repository** and add `https://hkrn.github.io/vpm.json`. Then add **NDMF VRM Exporter** to your avatar project.
2. Put the avatar in a [T-pose](index.md#rest-pose), straighten curled fingers, and save the scene. [UniVRM](https://github.com/vrm-c/UniVRM) can set the pose, except for the fingers:
   1. Select the avatar root in the Hierarchy, open **VRM0 > Export VRM 0.x...**, and expand **T-Pose**.
   2. Press **Make T-Pose(unity internal)**. The other button, **Make T-Pose**, also moves the body.
   3. Close the window without exporting.
3. After you set the T-pose, check each object that an MA Bone Proxy in As Child Keep World Pose mode attaches to an arm or a hand. The arms have moved, so move each object back to its place on the bone. Otherwise, the object is also misplaced in VRChat.
4. Select the avatar root, add the **VRM Export Description** component in the Inspector, and fill in **Authors**. Then disable the component. If the component stays enabled, it writes a VRM on every Play mode start and VRChat upload.
5. Optional: to move the brows, cheeks, and lips too, [add Perfect Sync](perfect-sync.md).
6. On the disabled **VRM Export Description** component, press **Open NDMF Console to export VRM file**. For **Avatar platform**, choose `VRM 1.0 (NDMF VRM Exporter)`, press **Export**, and choose where to save the file.

## Adjust the VRM

| Problem | Fix |
|---|---|
| The eyes and mouth do not move | [Match the mesh rotation to the FBX](#mesh-rotation) |
| The toon look is gone | Use lilToon or MToon 1.0 materials. On **VRM Export Description**, turn off Enable PBR Compatible Conversion. |
| A hat or another object must stay out of the VRM | [Exclude it with MA Platform Filter](#vrm-only-changes) |
| The irises glow too brightly or turn white | [Lower the glow](#glowing-parts) |

### Mesh rotation

Set each skinned mesh object in the scene to the rotation that the same object has in the FBX asset. For example, if `Body` has rotation X −90 in the FBX and 0 in the scene, the exported blink and mouth shape keys push the eyelids and lips into the head. VRChat ignores this rotation.

### VRM-only changes

Add an MA Platform Filter component to the object in the Inspector, and set its platform to `com.github.hkrn.ndmf-vrm-exporter`.

- **Exclude** keeps the object out of the VRM.
- **Include** keeps the object only in the VRM.

The filter works only when you export from the NDMF Console.

### Glowing parts

In bright light, lilToon's Emission Fluorescence dims the glow. NDMF VRM Exporter ignores Emission Fluorescence, so the VRM glows at full strength. To halve the glow strength only in the VRM:

1. Install [TexTransTool](https://ttt.rs64.net/en/) from its VCC repository, `https://vpm.rs64.net/vpm.json`.
2. Inside the avatar in the Hierarchy, add an object named `VRM Emission` with an MA Platform Filter set to **Include**, as in [VRM-only changes](#vrm-only-changes).
3. On `VRM Emission`, add one TexTransTool MaterialModifier for each glowing material. In each MaterialModifier, set Emission Color to 0.73 times the red, green, and blue values in lilToon. For example, 1.414 becomes 1.03.

   If the color's alpha is below 1, also multiply the red, green, and blue values by alpha<sup>0.45</sup>, and set the alpha to 1.

Halving the glow suits an Emission Fluorescence of 0.75. The iris pattern stays visible in full light, and the glow stands out when you lower [Light](../settings.md#light) in animovi.

## Tested versions

Unity 2022.3.22f1, VRChat SDK Avatars 3.10.6, NDMF 1.15.1, NDMF VRM Exporter 1.5.2, Modular Avatar 1.19.3, lilToon 2.4.1, TexTransTool 1.0.2, and UniVRM 0.128.1.
