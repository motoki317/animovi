# Design

animovi turns one webcam and one web page into a VTubing setup. It reads your face, upper body, and hands from the camera image and moves a VRM avatar to match.

```
          your browser (the animovi page)
         ┌───────────────────────────────────┐
Webcam ─►│ tracking ─► VRM avatar ─► drawing │─► window capture in your streaming software
         └───────────────────────────────────┘
```

## Everything runs in the page

You open a URL and start. Tracking, the avatar, and your settings all live in the browser, so there is nothing to install and the camera image stays on your computer. The page downloads only the tracking runtime and models from public CDNs. To stream, you can [install animovi as an app](streaming.md) and capture its window.

animovi leaves out features that need a program outside the page. For example, the iPhone app [iFacialMocap](https://www.ifacialmocap.com/) sends face data over UDP, which a browser cannot receive, so animovi does not read it.

## One camera tracks the whole upper body

[MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/holistic_landmarker) finds face, body, and hand landmarks in the same camera frame. animovi turns those landmarks into head, spine, arm, wrist, and finger rotations, and turns the face blendshape scores into expressions. An arm moves only while the camera sees its hand, so an arm outside the frame rests at your side and does not stretch out in a T-pose.

## Track 10 times a second, draw at full rate

Tracking is the expensive part, so animovi tracks 10 camera frames per second by default and draws the avatar on every display refresh. On each drawn frame, the avatar moves part of the remaining way toward the latest tracking result, so it moves smoothly between results. When a result is late or tracking briefly loses you, the avatar stays at the last result instead of returning to its rest pose. This keeps a slow computer or a tracking slip from making the avatar move back and forth. You can adjust [Smoothing](settings.md#smoothing) and [Tracking FPS](settings.md#tracking-fps) to balance responsiveness against stability and CPU load.

## The view follows you

When you lean toward the camera or move across its image, the avatar grows or moves on screen in the same way, as if a camera operator followed you. [Follow position](settings.md#follow-position) is on by default. [Moving camera](settings.md#moving-camera), which turns the view when the physical camera moves, is off by default because animovi cannot reliably tell a moving camera from a turn of your own head and shoulders.

## Any VRM works, and a richer one shows more {#any-vrm}

For each face movement, such as a blink or an open jaw, animovi uses the avatar's matching [Perfect Sync](avatars/perfect-sync.md) expression when available, and otherwise falls back to the standard VRM blink and mouth expressions. A plain VRM blinks and talks, and an avatar with Perfect Sync expressions also moves its brows, cheeks, and lips. animovi leaves emotion expressions such as `happy` alone, because they can switch off blinks, mouth shapes, and gaze while active.
