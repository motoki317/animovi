# User guide

animovi needs a browser with WebGL2 and camera access. If the browser lacks either one, animovi shows "Browser Not Supported".

## Avatars

Click **Import VRM** in the settings panel and choose a `.vrm` or `.glb` file. animovi accepts VRM 0.x and 1.x, and has no default avatar.

animovi keeps up to 10 avatars in your browser and loads the last-used one on startup. Click a thumbnail to switch avatars, and click its **X** to delete it. When you import an 11th avatar, animovi deletes the one you used least recently.

Under **Avatar**, a line shows how animovi drives the loaded avatar's face, for example "Perfect Sync 16 · bone gaze":

- **Perfect Sync N**: the avatar has N expressions named after the camera's face movements, such as `EyeBlinkLeft` or `JawOpen`, and animovi drives each one. To add these expressions to a VRChat avatar, see [Perfect Sync avatars](perfect-sync.md).
- **preset blink** and **preset mouth**: for movements without a Perfect Sync expression, animovi uses the avatar's standard blink expressions and its `aa`, `ou`, and `oh` mouth expressions.
- **bone gaze**: the eyes follow your gaze by rotating the eye bones.

animovi never drives emotion expressions such as `happy`, because they can block blinks and mouth movement while they are active.

## Tracking

- **Face Tracking**, **Pose Tracking**, and **Hand Tracking** turn each part of the tracking on or off. Pose Tracking moves the spine and follows each arm while the camera sees its hand, even with Hand Tracking off. If the camera reports an implausible shoulder tilt or turn, the spine briefly holds its last pose and then eases to rest without interrupting arm tracking. Hand Tracking moves the wrists and fingers. **Hand Tracking** is off by default, and wrist rotation also needs Pose Tracking.
- **Smoothing** runs from 0 (off) to 0.9 (strongest). On every drawn frame, the avatar eases toward the latest tracking result, so motion looks the same at any frame rate. The eyes and mouth use a fixed, faster rate.
- **Tracking FPS** (10–60) limits how often animovi reads the camera. **Drawing FPS** (15–120) limits how often it draws the avatar.

## Camera

Drag to orbit the view, scroll to zoom, and right-drag to pan. **Height** moves the view up and down, and **Distance** moves it closer and farther. animovi keeps the view across reloads, relative to the avatar's size, so switching avatars keeps the shot. **Reset view** returns to the default head-and-chest shot.

With **Follow position** on (the default), the avatar moves and changes size on screen as you move across the frame or lean toward the camera, the way the camera sees you. animovi measures your movement from where you were when tracking started. To make your current position the new starting point, press R or click **Recenter (R)**.

If the camera itself moves around you, for example a phone that someone else holds, also turn on **Moving camera**. The view then turns as the camera moves above, below, or around you. **Moving camera** is off by default, because turning your head and shoulders in front of a fixed camera can look like a moving camera.

**Position smoothing** sets how slowly the view follows your position, and **Angle smoothing** sets how slowly it turns with **Moving camera**. At 0 s, the view follows without easing.

## Lighting

**Light** sets the sun's brightness, and **Ambient** brightens the shaded areas. **Sun yaw** and **Sun pitch** aim the sun, which stays in place when you move the view. **Shadows** sets how dark the avatar's shadows are, and **Ambient occlusion** darkens creases and corners. Lighting changes appear immediately and persist across reloads.

## Background

Choose a solid color, **Transparent (OBS)** for an OBS browser source, or **Image**. animovi does not keep the image across reloads. After a reload, it shows the solid color until you choose an image again.

## Keyboard shortcuts

| Key | Action |
|-----|--------|
| H | Show or hide the settings panel |
| R | Recenter **Follow position** on your current position |
| D | Show or hide the tracking debug overlay |
| S | Show or hide the stick-figure overlay, which compares the raw tracking with the rotations applied to the bones |
| P | Show or hide the performance overlay |

## Install as an app

You can install animovi from the browser as an app. After one online visit, the page also loads offline, but tracking still needs a network connection, because the tracking models load from the internet.
