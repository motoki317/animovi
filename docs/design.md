# Design

<DesignFlow
  camera="Webcam"
  cdn="Public CDNs"
  downloads="Runtime and models"
  browser="Your browser"
  tracking="Tracking"
  avatar="VRM avatar"
  drawing="Drawing"
  capture="Window capture"
  streaming="Streaming software"
  aria-label="Camera images stay in the browser. MediaPipe uses the runtime and models from public CDNs to track movement. Streaming software captures only the drawn avatar window."
/>

## Everything runs in the page

Your camera image stays in the browser. [Stream the avatar window](streaming.md), not the webcam.

## One camera tracks the whole upper body

Keep your face, elbows, wrists, and hands in view.

## Keep the avatar close to your movements {#track-10-times-a-second-draw-at-full-rate}

By default, tracking runs less often than drawing to save CPU time. Between tracking updates, each draw moves the avatar toward the latest pose for smoother motion.

## The view follows you

[Follow position](settings.md#follow-position) is on by default. Leave [Moving camera](settings.md#moving-camera) off with a fixed camera because turning your shoulders can turn the view.

## Any VRM works, and a richer one shows more {#any-vrm}

Standard VRM expressions cover blinks and mouth movement. [Perfect Sync](avatars/perfect-sync.md) adds brows, cheeks, and lips. animovi skips emotions like `happy` because they can block blinks, mouth movement, and gaze.
