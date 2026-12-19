# Streaming

Install animovi as an app, then capture its window in your streaming software. The steps below use [OBS Studio](https://obsproject.com/). Other streaming software offers similar window sources and key filters.

1. Open [animovi.toki317.dev](https://animovi.toki317.dev) in Chrome and [install it as an app](https://support.google.com/chrome/answer/9658361). animovi then opens in its own window.
2. Under **Background**, choose **Solid Color** and click the green preset. Press P to hide the settings panel.

   ![Solid Color and the green preset under Background](./images/background-solid.webp)

3. In OBS, add a source that captures the animovi window: [macOS Screen Capture](https://obsproject.com/kb/macos-screen-capture-source) on macOS, or [Window Capture](https://obsproject.com/kb/window-capture-sources) on Windows and Linux. Crop the window's title bar out of the source.
4. Add a [Chroma Key](https://obsproject.com/kb/chroma-key-filter) filter to the source. Its default key color, green, removes the background.

Keep part of the animovi window on screen, for example beside OBS or on a second display. When another window covers the animovi window completely, the browser stops drawing it. OBS shows the last frame until you uncover the window.

## Browser source in OBS

OBS can also load animovi in a [browser source](https://obsproject.com/kb/browser-source). The source runs its own browser, so it needs its own camera access and its own copy of your avatar.

1. Start OBS with the `--enable-media-stream` [launch parameter](https://obsproject.com/kb/launch-parameters). Without it, animovi shows "Camera error: Permission denied". If OBS is already running, quit it first because the parameter applies only when OBS starts.

   On macOS, run this command to add an app named OBS (camera) to Applications:

   ```sh
   osacompile -o "/Applications/OBS (camera).app" -e 'do shell script "open -a OBS --args --enable-media-stream"'
   ```

   Open OBS from that app each time.
2. Add a browser source with the URL `https://animovi.toki317.dev`, and set its width and height to your canvas size.
3. Select the source and click **Interact**. In that window, click **Import VRM**, choose your avatar, and press P to hide the settings panel. OBS keeps the avatar and settings after a restart.
4. For a transparent background, choose **Transparent (OBS)** under **Background** in the Interact window.

   ![Transparent (OBS) under Background](./images/background-obs.webp)
