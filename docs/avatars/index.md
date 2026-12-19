# Avatars

animovi loads a VRM 0.x or 1.x avatar from a `.vrm` or `.glb` file. Most VRM avatars work as they are. This page lists what animovi reads from the file, so you can check an avatar that moves oddly.

To prepare an avatar:

- [Export from VRChat](vrm-export.md) turns a VRChat avatar into a VRM that animovi can use.
- [Add Perfect Sync](perfect-sync.md) adds the face expressions that let animovi move the brows, cheeks, and lips.

## Rest pose

<RestPose
  rest="Rest pose"
  level="Arms held level"
  t-pose="T-pose"
  a-pose="A-pose"
  aria-label="With your arms level, a T-pose avatar holds its arms level too. An A-pose avatar bends its arms about 40° too far toward the body and its hands cross."
/>

animovi expects the avatar's rest pose to be a T-pose with the arms horizontal, as VRM 1.0 requires ([VRM T-pose](https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/tpose.md)). animovi rotates each bone relative to the rest pose. Fingers that are curled at rest stay curled even when you open your hand.

## Face

animovi drives the face one channel at a time, such as the left eye's blink or the jaw. For each channel, it uses the avatar's matching [Perfect Sync expression](perfect-sync.md) when the avatar has one, and otherwise falls back to the standard VRM blink expressions (`blinkLeft` and `blinkRight`, or `blink`) and mouth expressions (`aa`, `ou`, and `oh`). Other channels, such as the brows, have no fallback. animovi never drives emotion expressions such as `happy` ([why](../design.md#any-vrm)).

The Avatar block of the [settings panel](../settings.md#avatar) shows what animovi found on the loaded avatar, for example "Perfect Sync 16 · bone gaze":

- Perfect Sync N: the number of Perfect Sync expressions that animovi drives.
- preset blink: blink channels without a Perfect Sync expression use the standard VRM blink expressions.
- preset mouth: mouth channels without a Perfect Sync expression use `aa`, `ou`, and `oh`.
- smiling blink: the avatar has a separate closed-eye expression for smiling ([Smiling blink](perfect-sync.md#smiling-blink)).
- bone gaze, preset gaze, or custom gaze: animovi moves the eyes by rotating the eye bones, using VRM look expressions, or using the avatar's eye-look expressions, respectively.
- no gaze: the avatar has no way to move its eyes.
