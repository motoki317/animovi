# Avatars

Use a VRM 0.x or 1.x avatar (`.vrm` or `.glb`).

[Export from VRChat](vrm-export.md) · [Add Perfect Sync](perfect-sync.md)

## Rest pose

<RestPose
  rest="Rest pose"
  level="Arms held level"
  t-pose="T-pose"
  a-pose="A-pose"
  aria-label="With your arms level, a T-pose avatar holds its arms level too. An A-pose avatar bends its arms about 40° too far toward the body and its hands cross."
/>

Export in a [T-pose](https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/tpose.md) with straight fingers. Curled fingers stay curled.

## Face

Check the line above **Import VRM** in [Settings](../settings.md#avatar).

- **Perfect Sync** counts supported expressions. For missing blinks or mouth movements, animovi uses **preset blink** (`blinkLeft` and `blinkRight`, or `blink`) and **preset mouth** (`aa`, `ou`, `oh`).
- **smiling blink** requires [separate eye expressions](perfect-sync.md#smiling-blink).
- **no gaze**: add eye bones or look expressions to move the eyes.
