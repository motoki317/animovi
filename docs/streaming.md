# Streaming

Capture the app window in your streaming software. These steps use [OBS Studio](https://obsproject.com/).

1. In Chrome, open [animovi](https://animovi.toki317.dev) and [install it as an app](https://support.google.com/chrome/answer/9658361).
2. Under **Background**, choose **Solid Color** → green. Press **P** to hide the panel.

   ![Solid Color and the green preset under Background](./images/background-solid.webp)

3. Capture the animovi window with [macOS Screen Capture](https://obsproject.com/kb/macos-screen-capture-source) or [Window Capture](https://obsproject.com/kb/window-capture-sources) (Windows and Linux). Crop out the title bar.
4. Add a [Chroma Key](https://obsproject.com/kb/chroma-key-filter) filter. Keep the default green.

> Keep part of the window visible, or the stream may freeze.

## Browser source in OBS

An [OBS browser source](https://obsproject.com/kb/browser-source) needs separate camera permission and its own avatar import.

1. Quit OBS, then launch it with [`--enable-media-stream`](https://obsproject.com/kb/launch-parameters). Without it, camera access is denied.

   On macOS, create a launcher once:

   ```sh
   osacompile -o "/Applications/OBS (camera).app" -e 'do shell script "open -a OBS --args --enable-media-stream"'
   ```

   Always launch **OBS (camera)** from Applications.
2. Add a browser source with the URL `https://animovi.toki317.dev`. Match its width and height to the canvas.
3. Select the source → **Interact** → **Import VRM**. Choose your avatar and press **P** to hide the panel.
4. For transparency, select **Background → Transparent (OBS)** in **Interact**.

   ![Transparent (OBS) under Background](./images/background-obs.webp)
