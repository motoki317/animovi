# animovi

animovi is a VTubing app that runs in your browser. It tracks your face, upper body, and hands through your camera and moves your VRM avatar in real time.

> **Warning:** Claude Code wrote all of the code in this app, and the author has not read it. If you find code that uses copyrighted material inappropriately, or any other bug, please [open an issue](https://github.com/motoki317/animovi/issues).

- **Nothing to install.** Open the page, allow the camera, and import a VRM. Tracking runs inside your browser, and animovi has no server that receives your camera video.
- **Expressive faces.** animovi reads 51 face movements from the camera, such as blinks, brow raises, and mouth shapes. An avatar with Perfect Sync expressions follows each of them. Other avatars still blink and move their mouths through their standard VRM expressions.
- **Moves the way the camera sees you.** The avatar shifts and changes size on screen as you move, and it can also follow a camera that moves around you.
- **Ready for streaming.** Show the avatar on a solid color, on an image, or on a transparent background for an OBS browser source.

## Try it

1. Open https://animovi.ns.toki317.dev and allow camera access.
2. In the settings panel, click **Import VRM** and choose a `.vrm` or `.glb` file. animovi remembers the avatar for your next visit.
3. Move, blink, and talk. Press H to hide the settings panel.

To use a VRChat avatar, export it to VRM first, as [Export a VRChat avatar](docs/vrm-export.md) describes. If the avatar has face-tracking blendshapes, add Perfect Sync expressions before you export it, as [Perfect Sync avatars](docs/perfect-sync.md) describes.

## Docs

- [User guide](docs/user-guide.md): every setting and keyboard shortcut.
- [Export a VRChat avatar](docs/vrm-export.md): turn a VRChat avatar into a VRM for animovi.
- [Perfect Sync avatars](docs/perfect-sync.md): add Perfect Sync expressions to a VRChat avatar.
- [Development](docs/development.md): run animovi yourself, run the tests, and see how it works.

animovi uses the [MIT License](LICENSE). [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) credits the projects behind it.
