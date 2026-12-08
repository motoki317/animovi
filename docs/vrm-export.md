# Exporting a VRChat avatar to VRM

This page explains how the author exports VRChat avatars (Lesser Mokuri v4.2.0 and Neromia) to VRM 1.0 for animovi with [NDMF VRM Exporter](https://github.com/hkrn/ndmf-vrm-exporter). The goal is a VRM that keeps the avatar's toon shading, glowing eyes, and ear physics, and that has the T-pose rest pose that VRM 1.0 requires. All setup uses Inspector components and existing editor tools, so the export needs no custom editor script. To add Perfect Sync expressions, also see [docs/perfect-sync.md](perfect-sync.md).

The author's Unity projects use Unity 2022.3.22f1, VRChat SDK Avatars 3.10.6, NDMF 1.15.1, NDMF VRM Exporter 1.5.0, Modular Avatar 1.19.3, lilToon 2.4.1, TexTransTool 1.0.2, and UniVRM 0.128.1.

## Set up the export

1. **Export from the avatar that uses lilToon materials.** NDMF VRM Exporter converts only lilToon and MToon 1.0 materials to MToon. Other shaders, including the MToon shader of a UniVRM 0.x avatar, become plain glTF PBR materials and lose the toon look.
2. **Put the avatar in a T-pose, and save the scene.** VRM 1.0 requires the rest pose to be a T-pose with horizontal arms ([VRM T-pose](https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/tpose.md)). NDMF VRM Exporter writes the avatar's scene pose as it is. Because three-vrm treats the rest pose as every bone's zero rotation, an A-pose avatar's arms bend about 40° too far toward the body in animovi, and the hands cross.

   To set the T-pose with [UniVRM](https://github.com/vrm-c/UniVRM), select the avatar root, open **VRM0 > Export VRM 0.x...**, expand **T-Pose**, and press **Make T-Pose(unity internal)**. Then close the window without exporting. This button runs Unity's Enforce T-Pose, which rotates only the bones that break a T-pose. On Lesser Mokuri, it rotated only the arms. Do not use **Make T-Pose**, because it also moves the body and shifts objects that MA Bone Proxy attaches in the VRChat build.

   After setting the T-pose, check every MA Bone Proxy that attaches an object to an arm or a hand in As Child Keep World Pose mode. Because MA attaches these objects at their scene positions, move each one back to where it sat on its target bone (for example, Lesser Mokuri's `HR Counter` on the left hand). Otherwise, it also lands in the wrong place on that bone in VRChat. An outfit merged by MA Merge Armature with lock mode Base → Merged follows the arms on its own. Because the VRChat animator drives every humanoid bone, the new scene pose changes nothing else in VRChat ([measurement](architecture.md#vrchat-builds-after-the-vrm-export-setup)).

   **Make T-Pose(unity internal)** does not straighten the fingers. Lesser Mokuri's fingers remain curled 25° to 45° below the hand. Because animovi bends the fingers from their rest pose, an open hand keeps that curl.
3. **Keep each skinned mesh object at the rotation its FBX gives it.** Compare the rotation of each skinned mesh object in the scene with the same object in the FBX asset, and set them to match. NDMF VRM Exporter 1.5.0 writes vertex positions in the mesh object's current axes, but writes shape key offsets in the axes that the FBX stored the mesh in. When the two differ, every shape key in the VRM moves vertices the wrong way.

   For example, Lesser Mokuri's FBX has `Body` and `Body2` at rotation X −90, like `Armature`, but the author's prefab sets them to 0. In that VRM, the blink and mouth shape keys pushed the eyelids and lips back into the head instead of down, so the eyes and mouth did not move in animovi. Setting both objects back to X −90 fixed the blink and mouth.

   VRChat ignores the rotation of a skinned mesh object, so this setting does not change the avatar in VRChat ([measurement](architecture.md#vrchat-builds-after-the-vrm-export-setup)).
4. **Add the VRM Export Description component to the avatar root, then disable it.** Export with the NDMF Console as described in method 2 (使い方その２) of the exporter's [usage guide](https://github.com/hkrn/ndmf-vrm-exporter/blob/main/docs~/usage.md): choose the avatar platform `VRM 1.0 (NDMF VRM Exporter)` and press Export. While the component is enabled, every Play and VRChat upload also writes a VRM to `Assets/NDMF VRM Exporter/<scene name>/<avatar name>.vrm`. That build targets the VRChat platform, so MA Platform Filter drops the VRM-only objects and keeps objects marked Exclude.
5. **Leave Enable PBR Compatible Conversion off.** When it is on, the exporter writes lilToon materials that use PBR-like features as glTF PBR materials instead of MToon. Version 1.4.0 turned this option on by default. A component saved with 1.4.0 keeps it on after an upgrade to 1.5.0, as happened on Neromia's component.
6. **Use MA Platform Filter for VRM-only changes.** Set its platform to `com.github.hkrn.ndmf-vrm-exporter`. Exclude omits the object from the VRM, as used for Lesser Mokuri's hat. Include keeps the object only in the VRM, as used for `VRM Emission` and `VRM PhysBones` below. MA Platform Filter works only with the NDMF Console export from step 4.

## Glowing eyes

Neromia's eyes and parts of its body glow through lilToon emission. Their Emission Main Strength is 1, so lilToon multiplies the emission by the main texture, and the irises glow in their own colors. NDMF VRM Exporter scales the emission by 1 − Emission Main Strength, so with a value of 1 the VRM has no emission.

To reproduce the glow in the VRM, first install [TexTransTool](https://ttt.rs64.net/en/) from its VCC repository, `https://vpm.rs64.net/vpm.json`. Then add a VRM-only object named `VRM Emission` (MA Platform Filter, Include) that holds these TexTransTool components:

- **TextureBlender in Mul mode**: one per emission mask. Each blender multiplies the mask by the material's main texture, so the VRM's emission texture carries the iris colors. During the build, a TextureBlender replaces its target texture, the mask, in every material that uses it, so one blender covers both the face and emote materials.
- **MaterialModifier**: one per material. Each modifier sets Emission Main Strength to 0 and Emission Color to the strength that lilToon shows under dim light. lilToon's Emission Fluorescence (0.75 on Neromia) weakens the emission as the light gets brighter. With that setting, lilToon shows a quarter of the emission color in full light and about half under light between 0.2 and 0.5. A VRM has one emission strength for all light levels, so use half of the emission color, the level at which the glow shows against the skin ([measurement](architecture.md#liltoon-emission-under-dim-light)). For the body material, also multiply by the emission color's alpha (0.8), because lilToon scales the emission by that alpha. NDMF VRM Exporter reads Emission Color as sRGB and converts it to linear, so enter the sRGB values:

  | Material | Emission Color in lilToon | Linear value in the VRM | Value to enter |
  |---|---|---|---|
  | Face | 1.414 | 0.707 | 0.858 |
  | Emote | 1 | 0.5 | 0.735 |
  | Body | 1.414, alpha 0.8 | 0.566 | 0.777 |

MToon adds emission after lighting, so in animovi the glow shows when you lower Light in the Lighting block.

## Ear physics

NDMF VRM Exporter 1.5.0 ignores the PhysBone setting Gravity Falloff ([hkrn/ndmf-vrm-exporter#182](https://github.com/hkrn/ndmf-vrm-exporter/issues/182)). In VRChat, a Gravity Falloff of 1 removes gravity while a bone is at its rest pose. Lesser Mokuri's ears therefore stand up in VRChat but hang down in the VRM.

Until the exporter converts Gravity Falloff, Lesser Mokuri uses this workaround for its ear and tail PhysBones:

- The VRM Export Description lists the objects that hold those PhysBones (`Ear`, `HairEar`, and `PhysBone（Tail）`) under Excluded Spring Bones. The exporter skips every PhysBone on a listed object. VRChat builds ignore the list.
- A VRM-only object named `VRM PhysBones` (MA Platform Filter, Include) holds copies of those PhysBones with Gravity set to 0.

The copies do not follow later edits to the originals. Once the exporter converts Gravity Falloff, remove the copies and the Excluded Spring Bones entries.
