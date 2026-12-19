# Settings

The settings panel on the right of animovi holds every setting, from top to bottom in the order of this page. animovi saves the settings in your browser and restores them on your next visit. Press P to hide or show the panel.

## Avatar

<img src="./images/settings-avatar.webp" width="299" alt="The Avatar block with its face line, the Import VRM button, and one saved avatar">

### Import VRM

Choose a `.vrm` or `.glb` file with a VRM 0.x or 1.x avatar. animovi starts without an avatar until you import one. [Avatars](avatars/) explains what animovi needs from the file.

The line above **Import VRM** shows how animovi drives the loaded avatar's face, for example "Perfect Sync 0 · preset blink · preset mouth · bone gaze". [Face](avatars/#face) explains each item.

### Avatar gallery

Click a thumbnail to switch avatars or its **X** to delete it. animovi saves up to 10 avatars in your browser and restores the last one you used. Importing an 11th avatar removes the least recently used one.

## Tracking

### Smoothing

Steadies the avatar's movement. Range 0–0.9, default 0.7. Higher values steady it more but make it follow you with more delay, and 0 turns smoothing off. Facial expressions and gaze ignore this setting and follow at a fixed rate. [Design](design.md#track-10-times-a-second-draw-at-full-rate) explains how the avatar moves between tracking results.

### Face Tracking

On by default. Follows head movement, facial expressions, and gaze.

### Pose Tracking

On by default. Moves the spine and follows each arm as long as pose tracking can locate the elbow and wrist. If it sees your body but loses the arm for more than half a second, that arm rests at your side. If a shoulder tilt or turn is implausible, the spine keeps its last pose while the arms keep tracking.

Even with **Hand Tracking** off, turning your palm twists the forearm. The wrist also bends within its natural range. If the hand detector misses a hand, the forearm keeps its twist and the wrist keeps its bend until the arm rests.

### Hand Tracking

On by default. Follows finger curl and spread. If the hand detector misses a hand, the fingers hold their last pose until the arm rests.

### Tracking FPS

Sets the maximum number of camera frames animovi sends to tracking per second (5–20, default 10). Lower values reduce CPU use but leave more time between updates.

### Drawing FPS

**Match display refresh rate** (on by default) limits drawing to one frame per display refresh. Uncheck it to set a limit of 15–120 fps (initially 60).

In either mode, animovi skips a draw if the GPU is still working on the previous one. It leaves image quality and your saved limit unchanged. Press D to compare [actual rates](#debug-view) with your settings.

#### If the avatar moves in steps or lags

Press D to open the [debug view](#debug-view). If **Draw skips/s** shows a **GPU busy** count above 0 or the **GPU render** bar is red, set [Ambient occlusion](#ambient-occlusion) to 0. If the avatar still lags, set [Shadows](#shadows) to 0.

On an M4 Max MacBook with ambient occlusion at 0.1 and shadows at 0.5, turning off ambient occlusion saves about 1.5 ms of GPU time per draw, and turning off shadows saves about 0.9 ms.

## Camera

Drag to orbit, scroll to zoom, and right-drag to pan. animovi saves the view relative to avatar size, so the shot survives reloads and avatar switches.

### Height

Moves the view up or down. Range −1.5 to 0.5, default 0.2, measured in rest-pose hip-to-head lengths.

### Distance

Moves the view closer or farther away. Range 0.8–6, default 3.4, in the same units as **Height**.

### Follow position

On by default. Moves and resizes the avatar on screen as you move across the camera image or lean toward the camera. Tracking captures a neutral position from the first steady detections. When tracking loses you, the avatar stays where it was on screen.

### Moving camera

Off by default and available when **Follow position** is on. Turns the view as the physical camera moves above, below, or around you. Turning your head and shoulders in front of a fixed camera can also turn the view.

### Position smoothing

Sets how quickly the view follows your position. Range 0–1 s, default 0.30 s. At 0 s, it follows immediately.

### Angle smoothing

Sets how quickly the view turns when **Moving camera** is on. Range 0–2 s, default 0.80 s. At 0 s, it turns immediately.

### Recenter (R)

Captures a new neutral position for camera follow. Press R or click **Recenter (R)**.

### Reset view

Restores the default head-and-chest shot.

## Lighting

Lighting changes apply immediately and persist across reloads.

### Light

Sets sun brightness. Range 0–2, default 1.

### Ambient

Brightens shaded areas. Range 0–1, default 0.

### Sun yaw

Turns the sun around the avatar. Range −180° to 180°, default −55°. The sun stays in place when the view moves.

### Sun pitch

Raises or lowers the sun. Range −30° to 90°, default 40°.

### Shadows

Sets how dark the avatar's cast shadows are. Range 0–1, default 0.5. At 0, the sun casts no shadows.

### Ambient occlusion

Darkens creases and corners. Range 0–1, default 0 (off). To reduce GPU load, animovi computes only ambient occlusion at a quarter of the image width and height. Fine shading may look softer as a result.

## Background

### Solid Color

Fills the background with the color you pick in **Color**, or with a preset such as green for [chroma keying](streaming.md).

### Transparent (OBS)

Leaves the background transparent for an [OBS browser source](streaming.md#browser-source-in-obs).

### Image

Choose a file with **Upload Background Image**. After a reload, animovi shows the solid color until you choose an image again.

## Debug view

Press D or click **Debug (D)** at the bottom of the settings panel to see what animovi detects and how fast it tracks and draws. Repeat either action to hide the view.

![Draw skips/s and GPU render in the debug view](./images/debug.webp)

- **Detection:** A green dot means animovi detects your face, pose, or the corresponding hand.
- **Frame rates:** Compare each **target** with the last second. **requests/s** counts accepted tracking requests. **results/s** counts replies. **draws/s** counts draws submitted to the GPU, not frames shown on screen.
- **Tracking skips/s:** Counts ticks skipped because tracking was still busy (**busy**) or had no new image (**no image**).
- **Draw skips/s:** Counts ticks skipped because the GPU was still working on the previous draw (**GPU busy**) or the next draw was not due yet (**cap**).
- **Time bars:** Each bar shows the average of the last 60 samples. The thin tick marks the maximum. A bar turns red when the average exceeds the dashed line, which marks the time available per frame (100 ms at 10 fps). Stripes on **GPU render** mean no measurement in the last second.

## Keyboard shortcuts

| Key | Action |
|-----|--------|
| P | Show or hide the settings panel |
| R | Recenter **Follow position** on your current position |
| D | Show or hide the [debug view](#debug-view) of tracking status and timings. **Debug (D)** at the bottom of the panel does the same |
