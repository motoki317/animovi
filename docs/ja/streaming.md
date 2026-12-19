# 配信

配信ソフトでアプリのウィンドウを取り込みます。ここでは[OBS Studio](https://obsproject.com/)を使います。

1. Chromeで[animovi](https://animovi.toki317.dev)を開き、[アプリとしてインストール](https://support.google.com/chrome/answer/9658361?hl=ja)します。
2. **Background** の **Solid Color** で緑を選び、**P** キーでパネルを隠します。

   ![BackgroundのSolid Colorと緑のプリセット](../images/background-solid.webp)

3. macOSでは[macOS画面キャプチャ](https://obsproject.com/kb/macos-screen-capture-source)、WindowsとLinuxでは[ウィンドウキャプチャ](https://obsproject.com/kb/window-capture-sources)でanimoviを取り込み、タイトルバーを切り取ります。
4. [クロマキー](https://obsproject.com/kb/chroma-key-filter)フィルタを追加します。色は標準の緑のままにします。

> 映像が止まらないように、ウィンドウの一部は常に画面に出しておきます。

## OBSのブラウザソース {#browser-source-in-obs}

[OBSのブラウザソース](https://obsproject.com/kb/browser-source)では、カメラの許可とアバターの読み込みが別途必要です。

1. OBSを終了し、[`--enable-media-stream`](https://obsproject.com/kb/launch-parameters)を付けて起動します。付けないとカメラを使えません。

   macOSでは初回だけ、次のコマンドで起動用アプリを作ります。

   ```sh
   osacompile -o "/Applications/OBS (camera).app" -e 'do shell script "open -a OBS --args --enable-media-stream"'
   ```

   毎回「アプリケーション」の **OBS (camera)** から起動します。
2. ブラウザソースに `https://animovi.toki317.dev` を指定し、幅と高さをキャンバスに合わせます。
3. ソース → **Interact**（対話）→ **Import VRM** でアバターを選び、**P** キーでパネルを隠します。
4. 透過するには **Interact** で **Background → Transparent (OBS)** を選びます。

   ![BackgroundのTransparent (OBS)](../images/background-obs.webp)
