# Exporting a VRChat avatar to VRM

This page explains how the author exports VRChat avatars (Lesser Mokuri and Neromia) to VRM 1.0 for animovi with [NDMF VRM Exporter](https://github.com/hkrn/ndmf-vrm-exporter). The goal is a VRM that keeps the avatar's toon shading, glowing eyes, and ear physics. All setup uses Inspector components, so the export needs no custom editor script. To add Perfect Sync expressions, also see [docs/perfect-sync.md](perfect-sync.md).

The author's Unity projects use Unity 2022.3.22f1, VRChat SDK Avatars 3.10.6, NDMF 1.15.1, NDMF VRM Exporter 1.5.0, Modular Avatar 1.19.3, lilToon 2.4.1, and TexTransTool 1.0.2.

## Set up the export

1. **Export from the avatar that uses lilToon materials.** NDMF VRM Exporter converts only lilToon and MToon 1.0 materials to MToon. Other shaders, including the MToon shader of a UniVRM 0.x avatar, become plain glTF PBR materials and lose the toon look.
2. **Add the VRM Export Description component to the avatar root, then disable it.** Export with the NDMF Console as described in method 2 (使い方その２) of the exporter's [usage guide](https://github.com/hkrn/ndmf-vrm-exporter/blob/main/docs~/usage.md): choose the avatar platform `VRM 1.0 (NDMF VRM Exporter)` and press Export. While the component is enabled, every Play and VRChat upload also writes a VRM to `Assets/NDMF VRM Exporter/<scene name>/<avatar name>.vrm`. That build targets the VRChat platform, so MA Platform Filter drops the VRM-only objects and keeps objects marked Exclude.
3. **Leave Enable PBR Compatible Conversion off.** When it is on, the exporter writes lilToon materials that use PBR-like features as glTF PBR materials instead of MToon. Version 1.4.0 turned this option on by default. A component saved with 1.4.0 keeps it on after an upgrade to 1.5.0, as happened on Neromia's component.
4. **Use MA Platform Filter for VRM-only changes.** Set its platform to `com.github.hkrn.ndmf-vrm-exporter`. Exclude omits the object from the VRM, as used for Lesser Mokuri's hat. Include keeps the object only in the VRM, as used for `VRM Emission` and `VRM PhysBones` below. MA Platform Filter works only with the NDMF Console export from step 2.

## Glowing eyes

Neromia's eyes and parts of its body glow through lilToon emission. Their Emission Main Strength is 1, so lilToon multiplies the emission by the main texture, and the irises glow in their own colors. NDMF VRM Exporter scales the emission by 1 − Emission Main Strength, so with a value of 1 the VRM has no emission.

To reproduce the glow in the VRM, first install [TexTransTool](https://ttt.rs64.net/en/) from its VCC repository, `https://vpm.rs64.net/vpm.json`. Then add a VRM-only object named `VRM Emission` (MA Platform Filter, Include) that holds these TexTransTool components:

- **TextureBlender in Mul mode**: one per emission mask. Each blender multiplies the mask by the material's main texture, so the VRM's emission texture carries the iris colors. During the build, a TextureBlender replaces its target texture, the mask, in every material that uses it, so one blender covers both the face and emote materials.
- **MaterialModifier**: one per material. Each modifier sets Emission Main Strength to 0 and Emission Color to the brightness that lilToon shows in full light. With Emission Fluorescence at 0.75, lilToon shows a quarter of the emission color in full light, so the face's color (1.414, 1.414, 1.414) becomes (0.354, 0.354, 0.354).

MToon adds emission after lighting, so in animovi the glow shows when you lower Light in the Lighting block.

## Ear physics

NDMF VRM Exporter 1.5.0 ignores the PhysBone setting Gravity Falloff ([hkrn/ndmf-vrm-exporter#182](https://github.com/hkrn/ndmf-vrm-exporter/issues/182)). In VRChat, a Gravity Falloff of 1 removes gravity while a bone is at its rest pose. Lesser Mokuri's ears therefore stand up in VRChat but hang down in the VRM.

Until the exporter converts Gravity Falloff, Lesser Mokuri uses this workaround for its ear and tail PhysBones:

- The VRM Export Description lists the objects that hold those PhysBones (`Ear`, `HairEar`, and `PhysBone（Tail）`) under Excluded Spring Bones. The exporter skips every PhysBone on a listed object. VRChat builds ignore the list.
- A VRM-only object named `VRM PhysBones` (MA Platform Filter, Include) holds copies of those PhysBones with Gravity set to 0.

The copies do not follow later edits to the originals. Once the exporter converts Gravity Falloff, remove the copies and the Excluded Spring Bones entries.
