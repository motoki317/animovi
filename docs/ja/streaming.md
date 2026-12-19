# 配信

animoviをアプリとしてインストールし、そのウィンドウを配信ソフトでキャプチャします。以下は[OBS Studio](https://obsproject.com/)での手順です。ほかの配信ソフトにも、同じようなウィンドウキャプチャとクロマキーの機能があります。

1. Chromeで[animovi.toki317.dev](https://animovi.toki317.dev)を開き、[アプリとしてインストール](https://support.google.com/chrome/answer/9658361?hl=ja)します。animoviが専用のウィンドウで開きます。
2. **Background**で**Solid Color**を選び、緑のプリセットをクリックします。Pキーを押して設定パネルを隠します。

   ![BackgroundのSolid Colorと緑のプリセット](../images/background-solid.webp)

3. OBSで、animoviのウィンドウをキャプチャするソースを追加します。macOSでは[macOS画面キャプチャ](https://obsproject.com/kb/macos-screen-capture-source)、WindowsとLinuxでは[ウィンドウキャプチャ](https://obsproject.com/kb/window-capture-sources)を使います。ソースからウィンドウのタイトルバーをクロップして取り除きます。
4. ソースに[クロマキー](https://obsproject.com/kb/chroma-key-filter)フィルタを追加します。標準のキーの色が緑なので、そのまま背景が消えます。

animoviのウィンドウは、OBSの横やサブディスプレイなどに、一部でも画面に出しておいてください。ほかのウィンドウで完全に隠れると、ブラウザが描画を止めます。その間、ウィンドウが再び見えるようになるまで、OBSには停止直前のフレームが映り続けます。

## OBSのブラウザソース {#browser-source-in-obs}

OBSの[ブラウザソース](https://obsproject.com/kb/browser-source)でanimoviを読み込むこともできます。ブラウザソースは独自のブラウザで動くので、カメラへのアクセス許可とアバターの読み込みも、ブラウザソースで別に行います。

1. OBSを[起動オプション](https://obsproject.com/kb/launch-parameters)`--enable-media-stream`付きで起動します。付けずに起動すると、animoviに「Camera error: Permission denied」と表示されます。起動オプションはOBSの起動時にだけ効くので、OBSがすでに動いているときは先に終了します。

   macOSでは、次のコマンドを実行して「OBS (camera)」というアプリをアプリケーションフォルダに追加します。

   ```sh
   osacompile -o "/Applications/OBS (camera).app" -e 'do shell script "open -a OBS --args --enable-media-stream"'
   ```

   OBSは毎回「OBS (camera)」から開きます。
2. URLを`https://animovi.toki317.dev`にしてブラウザソースを追加し、幅と高さをキャンバスのサイズに合わせます。
3. ソースを選んで**Interact**（対話）をクリックします。開いたウィンドウで**Import VRM**をクリックしてアバターを選び、Pキーを押して設定パネルを隠します。アバターと設定は、OBSを再起動しても残ります。
4. 背景を透過するには、Interactのウィンドウで**Background**の**Transparent (OBS)** を選びます。

   ![BackgroundのTransparent (OBS)](../images/background-obs.webp)
