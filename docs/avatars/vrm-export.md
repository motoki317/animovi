# Export from VRChat

Follow these steps to export a VRChat avatar to VRM 1.0 with [NDMF VRM Exporter](https://github.com/hkrn/ndmf-vrm-exporter). The VRM keeps the avatar's toon shading, glowing parts, and PhysBones, and has the T-pose rest pose that animovi needs ([Rest pose](index.md#rest-pose)). Every step uses Inspector components and existing editor tools, and the changes leave the avatar unchanged in VRChat. To add face-tracking expressions, also follow [Add Perfect Sync](perfect-sync.md).

These steps were tested with Unity 2022.3.22f1, VRChat SDK Avatars 3.10.6, NDMF 1.15.1, NDMF VRM Exporter 1.5.0, Modular Avatar 1.19.3, lilToon 2.4.1, TexTransTool 1.0.2, and UniVRM 0.128.1.

## Set up the export

1. Start from the avatar that uses lilToon materials. NDMF VRM Exporter converts only lilToon and MToon 1.0 materials to MToon. Other shaders, including the MToon shader of a UniVRM 0.x avatar, become plain glTF PBR materials and lose the toon look.
2. Put the avatar in a T-pose, and save the scene. NDMF VRM Exporter writes the avatar's scene pose as its rest pose.

   To set the T-pose with [UniVRM](https://github.com/vrm-c/UniVRM), select the avatar root, open **VRM0 > Export VRM 0.x...**, expand **T-Pose**, and press **Make T-Pose(unity internal)**. Then close the window without exporting. This button runs Unity's Enforce T-Pose, which rotates only the bones that break a T-pose. Avoid **Make T-Pose**, because it also moves the body and shifts objects that MA Bone Proxy attaches in the VRChat build.

   After setting the T-pose, check every MA Bone Proxy that attaches an object to an arm or a hand in As Child Keep World Pose mode. MA attaches these objects at their scene positions, so move each one back to where it sat on its target bone. Otherwise, the object also lands in the wrong place in VRChat. An outfit merged by MA Merge Armature with lock mode Base → Merged follows the arms on its own. The VRChat animator drives every humanoid bone, so the new scene pose changes nothing else in VRChat.

   **Make T-Pose(unity internal)** leaves the fingers as they are, so curled fingers stay curled in animovi.
3. Keep each skinned mesh object at the rotation its FBX gives it. Compare the rotation of each skinned mesh object in the scene with the same object in the FBX asset, and set them to match. NDMF VRM Exporter 1.5.0 writes vertex positions in the mesh object's current axes, but writes shape key offsets in the axes that the FBX stored the mesh in. When the two differ, every shape key in the VRM moves vertices the wrong way. For example, if the FBX has `Body` at rotation X −90 and the prefab sets it to 0, the blink and mouth shape keys push the eyelids and lips into the head, and the eyes and mouth do not move in animovi. VRChat ignores the rotation of a skinned mesh object, so this change does not affect the avatar in VRChat.
4. Add the VRM Export Description component to the avatar root, then disable it. While the component is enabled, every Play and VRChat upload also writes a VRM to `Assets/NDMF VRM Exporter/<scene name>/<avatar name>.vrm`. That build targets the VRChat platform, so MA Platform Filter drops the VRM-only objects and keeps objects marked Exclude.
5. On **VRM Export Description**, leave Enable PBR Compatible Conversion off. When it is on, the exporter writes lilToon materials that use PBR-like features as glTF PBR materials instead of MToon. Version 1.4.0 turned this option on by default, and a component saved with 1.4.0 keeps it on after an upgrade to 1.5.0.
6. Use MA Platform Filter for VRM-only changes. Set its platform to `com.github.hkrn.ndmf-vrm-exporter`. Exclude omits the object from the VRM, for example a hat that you want only in VRChat. Include keeps the object only in the VRM, as in the next two sections. MA Platform Filter works only with the NDMF Console export.
7. After completing the setup above and any sections below that apply to your avatar, export with the NDMF Console as described in method 2 (使い方その２) of the exporter's [usage guide](https://github.com/hkrn/ndmf-vrm-exporter/blob/main/docs~/usage.md): choose the avatar platform `VRM 1.0 (NDMF VRM Exporter)` and press Export.

## Glowing parts

In lilToon, Emission Main Strength sets how much the main texture colors the emission. At a strength of 1, glowing irises glow in their own colors. NDMF VRM Exporter instead scales the emission by 1 − Emission Main Strength, so at a strength of 1 the VRM has no emission.

To keep the glow, install [TexTransTool](https://ttt.rs64.net/en/) from its VCC repository, `https://vpm.rs64.net/vpm.json`. Then add a VRM-only object named `VRM Emission` (MA Platform Filter, Include) with these TexTransTool components:

- TextureBlender in Mul mode (one per emission mask): Multiplies the mask by the material's main texture, so the VRM's emission texture carries the main texture's colors. During the build, a TextureBlender replaces its target texture, the mask, in every material that uses it, so one blender covers every material that shares the mask.
- MaterialModifier (one per material): Sets Emission Main Strength to 0 and Emission Color to the strength that lilToon shows under dim light. lilToon's Emission Fluorescence weakens the emission as the light gets brighter. At a fluorescence of 0.75, lilToon shows a quarter of the emission color in full light and about half under light between 0.2 and 0.5 ([measurement](../development/architecture.md#liltoon-emission-under-dim-light)). A VRM has one emission strength for all light levels, so use half of the emission color, the level at which the glow shows against the skin. If the emission color's alpha is below 1, also multiply by the alpha, because lilToon scales the emission by it. NDMF VRM Exporter reads Emission Color as sRGB and converts it to linear, so convert the linear value you want to sRGB before you enter it. For example, a lilToon Emission Color of 1.414 at fluorescence 0.75 gives a linear 0.707, entered as 0.858.

MToon adds emission after lighting, so in animovi the glow shows when you lower [Light](../settings.md#light).

## PhysBones with Gravity Falloff

NDMF VRM Exporter 1.5.0 ignores the PhysBone setting Gravity Falloff ([hkrn/ndmf-vrm-exporter#182](https://github.com/hkrn/ndmf-vrm-exporter/issues/182)). In VRChat, a Gravity Falloff of 1 removes gravity while a bone is at its rest pose, so ears that stand up in VRChat hang down in the VRM.

Until the exporter converts Gravity Falloff, work around it for each affected PhysBone:

- In the VRM Export Description, list the objects that hold those PhysBones under Excluded Spring Bones. The exporter skips every PhysBone on a listed object. VRChat builds ignore the list.
- Add a VRM-only object named `VRM PhysBones` (MA Platform Filter, Include) that holds copies of those PhysBones with Gravity set to 0.

The copies do not follow later edits to the originals. Once the exporter converts Gravity Falloff, remove the copies and the Excluded Spring Bones entries.
