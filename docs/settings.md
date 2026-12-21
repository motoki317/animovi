# Settings

Press **P** to show or hide the panel. This browser saves your settings.

## Avatar

<img src="./images/settings-avatar.webp" width="299" alt="The Avatar block with its face line, the Import VRM button, and one saved avatar">

### Import VRM

Choose a [VRM avatar](avatars/) (`.vrm` or `.glb`, VRM 0.x or 1.x). [Check face support](avatars/#face).

### Avatar gallery

Click a thumbnail to switch or **X** to delete. The browser restores your last avatar. Importing an 11th removes the least recently used of the 10 saved avatars.

## Tracking

### Smoothing

0–0.9, default 0.7. Higher values reduce jitter but add delay. Set to 0 to turn off. Does not affect facial expressions or gaze.

### Face Tracking

On by default. Follows head movement, facial expressions, and gaze.

### Pose Tracking

On by default. Keep elbows and wrists visible or the avatar may lower its arms. Wrist tracking works without **Hand Tracking**.

### Hand Tracking

On by default. Tracks finger curl and spread.

### Tracking FPS

5–20 fps, default 10. Lower values save CPU but update the pose less often.

### Drawing FPS

**Match display refresh rate** is on by default. Turn it off to set 15–120 fps (initially 60).

#### If the avatar moves in steps or lags

[Check GPU load in the debug view](#debug-view).

## Camera

Drag to orbit · Scroll to zoom · Right-drag to pan

### Height

−1.5 to 0.5, default 0.2 (rest-pose hip-to-head lengths). Moves the view up or down.

### Distance

0.8–6, default 3.4 (same units as **Height**). Moves the view closer or farther away.

### Follow position

On by default. Follows your position and distance from the camera.

### Moving camera

Off by default. Requires **Follow position**. Turns the view with the camera. Turning your head or shoulders can also turn the view.

### Position smoothing

0–1 s, default 0.30 s. Smooths changes in position. Set to 0 for immediate movement.

### Angle smoothing

0–2 s, default 0.80 s. Turn smoothing for **Moving camera**. Set to 0 for immediate turns.

### Recenter (R)

Press **R** or click **Recenter** to center the view on your current position.

### Reset view

Restores the default head-and-chest shot.

## Lighting

### Light

0–2, default 1. Sets sun brightness.

### Ambient

0–1, default 0. Brightens shaded areas.

### Sun yaw

−180° to 180°, default −55°. Sets sun direction around the avatar.

### Sun pitch

−30° to 90°, default 40°. Raises or lowers the sun.

### Shadows

0–1, default 0.5. Sets shadow darkness. Set to 0 for no shadows.

### Ambient occlusion

0–1, default 0 (off). Darkens creases and corners.

## Background

### Solid Color

Pick a color or a preset such as green for [chroma keying](streaming.md).

### Transparent (OBS)

Leaves the background transparent for an [OBS browser source](streaming.md#browser-source-in-obs).

### Image

Choose a file with **Upload Background Image**. This browser keeps the image across reloads and browser restarts. Choosing another image replaces the saved image.

## Debug view

Press **D** or click **Debug (D)**.

![Draw skips/s and GPU render in the debug view](./images/debug.webp)

If **GPU busy** is above 0 or the **GPU render** bar is red:

1. Set [Ambient occlusion](#ambient-occlusion) to 0.
2. Still lagging? Set [Shadows](#shadows) to 0.

## Keyboard shortcuts

| Key | Action |
|-----|--------|
| P | Show or hide the settings panel |
| R | Recenter **Follow position** on your current position |
| D | Show or hide the [debug view](#debug-view) |
