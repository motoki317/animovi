# Third-party notices

animovi builds on these projects:

- [VMagicMirror](https://github.com/malaybaku/VMagicMirror) (MIT): the lighting settings follow its [Effects tab](https://malaybaku.github.io/VMagicMirror/en/docs/effects/). The iFacialMocap parser also uses the channel names and Unity Euler rotation convention from VMagicMirror's iFacialMocap receiver. This project copies no code from it.
- [VRM Studio](https://github.com/vucinatim/vrm-studio): architecture reference for VRM and MediaPipe integration
- [KalidoKit](https://github.com/yeemachine/kalidokit) (MIT): the idea of computing bone rotations directly from landmark directions instead of inverse kinematics
- [Wawa Sensei tutorial](https://wawasensei.dev/tuto/vrm-avatar-with-threejs-react-three-fiber-and-mediapipe): learning resource
- [Three.js](https://github.com/mrdoob/three.js) (MIT): quaternion-to-Euler math reference
- [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache-2.0): face, pose, and hand landmark detection
- [@pixiv/three-vrm](https://github.com/pixiv/three-vrm) (MIT): VRM loading and rendering
- [VRCFaceTracking ARKit comparison](https://docs.vrcft.io/docs/tutorial-avatars/tutorial-avatars-extras/compatibility/arkit): the Unity add-on uses its ARKit–Unified Expressions correspondences. Target spellings follow [UnifiedExpressions.cs](https://github.com/benaclejames/VRCFaceTracking/blob/master/VRCFaceTracking.Core/Params/Expressions/UnifiedExpressions.cs) (Apache-2.0).
- [VCam](https://github.com/vcamapp/app) (MIT): iFacialMocap gaze normalization follows `FacialMocapData.swift`. The [sample packet](https://github.com/vcamapp/app/blob/2401f32cc7b1c0f3e498ece9e0aa62b29ae7d8f5/app/xcode/Tests/VCamTrackingTests/FacialMocapTests.swift) in the parser tests is from VCam.
- [Red Hat Display](https://github.com/RedHatOfficial/RedHatFont) (SIL OFL 1.1): the typeface of the wordmark and tagline in the social image, stored as outlines in `docs/social/social-2x1.svg`.

### VCam sample packet

MIT License

Copyright (c) 2022 Tatsuya Tanaka

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
