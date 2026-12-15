# User guide

animovi needs WebGL2 and camera access. If the browser lacks either feature, animovi shows "Browser Not Supported".

## Avatars

### Import VRM

Choose a `.vrm` or `.glb` file with a VRM 0.x or 1.x avatar. animovi starts without an avatar until you import one.

### Avatar gallery

Click a thumbnail to switch avatars or its **X** to delete it. animovi saves up to 10 avatars in your browser and restores the last one you used. Importing an 11th avatar removes the least recently used one.

### Face capabilities

The line under **Avatar** describes how animovi drives the loaded avatar, for example "Perfect Sync 16 · bone gaze".

- **Perfect Sync N** counts the expressions matched to face movements such as `EyeBlinkLeft` or `JawOpen`. See [Perfect Sync avatars](perfect-sync.md).
- **preset blink** means animovi uses standard VRM blink expressions for blink channels without a Perfect Sync match.
- **preset mouth** means animovi uses `aa`, `ou`, and `oh` for mouth channels without a Perfect Sync match.
- **smiling blink** means the avatar has a separate closed-eye expression for smiling.
- **bone gaze** rotates the eye bones. **preset gaze** uses VRM look expressions. **custom gaze** uses the avatar's eye-look expressions. **no gaze** means the avatar has no usable gaze route.

Emotion expressions such as `happy` can block blinks and mouth movements, so animovi leaves them alone.

## Tracking

### Face Tracking

On by default. Follows head movement, facial expressions, and gaze.

### Pose Tracking

On by default. Moves the spine and follows each arm while tracking sees its hand, even with **Hand Tracking** off. If a shoulder tilt or turn is implausible, the spine briefly holds its pose and then eases to rest while the arms keep tracking.

### Hand Tracking

Off by default. Follows finger and wrist movement. Wrist rotation also needs **Pose Tracking**.

### Smoothing

Defaults to 0.7. Set 0 for no smoothing or 0.9 for the strongest smoothing. On each drawn frame, the avatar eases toward the latest tracking result at a rate independent of the frame rate. Between results, the head, spine, arms, and wrists continue their last movement so they keep moving at low tracking rates. Eyes and mouth use a fixed, faster rate.

### Tracking FPS

Sets the maximum number of camera frames per second sent to tracking (5–20, default 10). Lower values use less CPU, and a slow computer can process fewer frames than the setting.

### Drawing FPS

By default, **Match display refresh rate** draws the avatar once per display refresh. Uncheck it to cap drawing at 15–120 frames per second (60 when you first uncheck it).

## Camera

Drag to orbit, scroll to zoom, and right-drag to pan. animovi saves the view relative to avatar size, so the shot survives reloads and avatar switches.

### Height

Moves the view up or down. Range −1.5 to 0.5, default 0.2, measured in rest-pose hip-to-head lengths.

### Distance

Moves the view closer or farther away. Range 0.8–6, default 3.4, in the same units as **Height**.

### Follow position

On by default. Moves and resizes the avatar on screen as you move across the camera image or lean toward the camera. Tracking captures a neutral position from the first steady detections.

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

Darkens creases and corners. Range 0–1, default 0 (off).

## Background

### Solid Color

Fills the background with the selected **Color**.

### Transparent (OBS)

Leaves the background transparent for an OBS browser source.

### Image

Choose a file with **Upload Background Image**. After a reload, animovi shows the solid color until you choose an image again.

## Keyboard shortcuts

| Key | Action |
|-----|--------|
| H | Show or hide the settings panel |
| R | Recenter **Follow position** on your current position |
| D | Show or hide the tracking debug overlay |
| S | Show or hide the stick-figure overlay, which compares the raw tracking with the rotations applied to the bones |
| P | Show or hide the performance overlay |

## Install as an app

Use your browser's install option. After one online visit, the page also loads offline. Tracking still needs a connection to load its models.
