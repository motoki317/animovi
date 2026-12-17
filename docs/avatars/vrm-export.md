# Export from VRChat

Follow these steps to export a VRChat avatar to VRM 1.0 with [NDMF VRM Exporter](https://github.com/hkrn/ndmf-vrm-exporter). The VRM keeps the avatar's toon shading, glowing parts, and PhysBones, and has the T-pose rest pose that animovi needs ([Rest pose](index.md#rest-pose)). Every step uses Inspector components and existing editor tools, and the changes leave the avatar unchanged in VRChat. To add face-tracking expressions, also follow [Add Perfect Sync](perfect-sync.md).

These steps were tested with Unity 2022.3.22f1, VRChat SDK Avatars 3.10.6, NDMF 1.15.1, NDMF VRM Exporter 1.5.2, Modular Avatar 1.19.3, lilToon 2.4.1, TexTransTool 1.0.2, and UniVRM 0.128.1.

## Set up the export

1. Start from the avatar that uses lilToon materials. NDMF VRM Exporter converts only lilToon and MToon 1.0 materials to MToon. Other shaders, including the MToon shader of a UniVRM 0.x avatar, become plain glTF PBR materials and lose the toon look.
2. Put the avatar in a T-pose, and save the scene. NDMF VRM Exporter writes the avatar's scene pose as its rest pose.

   To set the T-pose with [UniVRM](https://github.com/vrm-c/UniVRM), select the avatar root, open **VRM0 > Export VRM 0.x...**, expand **T-Pose**, and press **Make T-Pose(unity internal)**. Then close the window without exporting. This button runs Unity's Enforce T-Pose, which rotates only the bones that break a T-pose. Avoid **Make T-Pose**, because it also moves the body and shifts objects that MA Bone Proxy attaches in the VRChat build.

   After setting the T-pose, check every MA Bone Proxy that attaches an object to an arm or a hand in As Child Keep World Pose mode. MA attaches these objects at their scene positions, so move each one back to where it sat on its target bone. Otherwise, the object also lands in the wrong place in VRChat. An outfit merged by MA Merge Armature with lock mode Base → Merged follows the arms on its own. The VRChat animator drives every humanoid bone, so the new scene pose changes nothing else in VRChat.

   **Make T-Pose(unity internal)** leaves the fingers as they are, so curled fingers stay curled in animovi.
3. Keep each skinned mesh object at the rotation its FBX gives it. Compare the rotation of each skinned mesh object in the scene with the same object in the FBX asset, and set them to match. NDMF VRM Exporter writes vertex positions in the mesh object's current axes, but writes shape key offsets in the axes that the FBX stored the mesh in. When the two differ, every shape key in the VRM moves vertices the wrong way. For example, if the FBX has `Body` at rotation X −90 and the prefab sets it to 0, the blink and mouth shape keys push the eyelids and lips into the head, and the eyes and mouth do not move in animovi. VRChat ignores the rotation of a skinned mesh object, so this change does not affect the avatar in VRChat.
4. Add the VRM Export Description component to the avatar root, then disable it. While the component is enabled, every Play and VRChat upload also writes a VRM to `Assets/NDMF VRM Exporter/<scene name>/<avatar name>.vrm`. That build targets the VRChat platform, so MA Platform Filter drops the VRM-only objects and keeps objects marked Exclude.
5. On **VRM Export Description**, leave Enable PBR Compatible Conversion off. When it is on, the exporter writes lilToon materials that use PBR-like features as glTF PBR materials instead of MToon. Version 1.4.0 turned this option on by default, and a component saved with 1.4.0 keeps it on after an upgrade to a later version.
6. Use MA Platform Filter for VRM-only changes. Set its platform to `com.github.hkrn.ndmf-vrm-exporter`. Exclude omits the object from the VRM, for example a hat that you want only in VRChat. Include keeps the object only in the VRM, as in [Glowing parts](#glowing-parts). MA Platform Filter works only with the NDMF Console export.
7. After completing the setup above and [Glowing parts](#glowing-parts) (if your avatar has glowing parts), export with the NDMF Console as described in method 2 (使い方その２) of the exporter's [usage guide](https://github.com/hkrn/ndmf-vrm-exporter/blob/main/docs~/usage.md): choose the avatar platform `VRM 1.0 (NDMF VRM Exporter)` and press Export.

## Glowing parts

NDMF VRM Exporter does not read lilToon's Emission Fluorescence and writes each material's Emission Color at full strength. If a material uses Emission Fluorescence, glowing irises look brighter in animovi than in VRChat, and parts of them turn white.

To lower the glow in the VRM only, install [TexTransTool](https://ttt.rs64.net/en/) from its VCC repository, `https://vpm.rs64.net/vpm.json`. Then add a VRM-only object named `VRM Emission` (MA Platform Filter, Include) with one TexTransTool MaterialModifier per glowing material, and set Emission Color in each:

1. Convert lilToon's Emission Color from sRGB to linear. NDMF VRM Exporter reads Emission Color as sRGB and converts it to linear.
2. Halve the linear value (for an Emission Fluorescence of 0.75). A VRM has one emission strength for all light levels, whereas lilToon shows a quarter of the emission color in full light and about half under light between 0.2 and 0.5. Halving the linear value keeps the iris pattern in full light and makes the glow stand out against the skin under dim light.
3. If the color's alpha is below 1, multiply the linear value by the alpha and set the alpha to 1. lilToon scales the linear emission by the alpha, whereas the exporter applies the alpha before converting the color to linear, which weakens the glow more.
4. Convert the resulting linear value back to sRGB and enter it. For example, a lilToon Emission Color of 1.414 is 2.14 in linear. Half of that is 1.07, which you enter as 1.03.

Leave Emission Main Strength as it is. The exporter uses it, as lilToon does, to color the emission with the main texture, so glowing irises glow in their own colors.

MToon adds emission after lighting, so in animovi the glow shows when you lower [Light](../settings.md#light).
