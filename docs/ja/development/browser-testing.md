# ブラウザでのテスト

手元の動画を使って、通常のブラウザまたは[agent-browser](https://github.com/vercel-labs/agent-browser) CLIでトラッキングをテストします。

## カメラの代わりに動画を流す {#feed-a-video-instead-of-the-camera}

動画とVRMは各自で用意します。`?footage=`パラメータを付けると、動画をループ再生してカメラのトラッキングパイプラインに流せます。

1. 人物が映った動画を、`public/__perf_footage.*`に一致する名前で`public/`にコピーします。このパターンはGitとDockerの無視対象です。
2. `npm run dev`を実行して`http://localhost:3000`を開き、**Import VRM** でVRMを読み込みます。agent-browserでは`agent-browser upload '[data-testid="vrm-file-input"]' <.vrmファイルのパス>`を実行します。
3. `/?footage=/<ファイル名>`（例：`/?footage=/__perf_footage.mp4`）を開きます。アプリは最後に使ったVRMを復元します。`/?footage=1`は`/?footage=/__perf_footage.webm`の省略形です。

Dキーを押すと、処理段階ごとの時間を確認できます。比較するときは毎回同じ動画を使ってください。単色など人物が映っていない動画では、アバターはレストポーズのままになるため、カメラのないマシンでスクリーンショットを撮るのに向いています。

## デバッグ表示を読む {#read-the-debug-view}

Dキーでデバッグ表示の表示と非表示を切り替えます。上から順に次の項目が表示されます。

- トラッキングの状態：パイプラインの状態、使用中のトランスポート、デリゲート、ランドマーカー、最後のフォールバックの理由が表示されます。顔、ポーズ、手のそれぞれの点は、MediaPipeが検出しているあいだ緑になります。
- 各FPSの設定値（**target**）と直近1秒を比べます。**requests/s**は受付、**results/s**は結果の受信、**draws/s**はサムネイルを除く描画指示（表示回数ではない）の回数です。GPU同期に失敗すると、描画は毎秒15回までになります。
- **new poses drawn/s**は各結果を初めて描画した回数です。**results/s**を下回り続けたら、描画前に次の結果に置き換わった回数（**replaced before draw/s**）を確認します。
- 受信ごとに依頼時点からの時間（**Request to result**）と受信間隔（**Result gap**）を測ります。描画ごとにその結果を依頼してからの時間（**Pose age at draw**）を測ります。各行に最新値と直近最大60回の**p95**（95パーセンタイル）を表示します。
- **Tracking skips/s**は処理中（**busy**）や新画像なし（**no image**）で依頼を見送った回数です。**Draw skips/s**は上限（**cap**）や前の描画の処理中（**GPU busy**）などで描画を見送った回数です。
- トラッキングと描画の処理時間：バーは直近60回の平均、細い目盛りは最大値です。
  - **frame**は1フレームの処理にかかった時間です。次のフレームまでの待ち時間は含みません。**Tracking**ではMediaPipeの検出開始からソルバーの処理が終わるまで、**Drawing**ではメインスレッドで描画処理を開始してから描画コマンドの送信などを終えるまでを測ります。
  - 破線は1フレームに使える時間（`1000 / 目標fps`ミリ秒）を示します。トラッキングの初期値は10 fpsなので、1フレームあたり100 msです。平均が破線を超えるとバーが赤くなります。
  - **Match display refresh rate**がオンなら、描画の有無を問わず直近60回の画面更新間隔の最短値（上限16.7ms）を描画の基準にします。
  - **CPU**はメインスレッドのJavaScript、**GPU render**はデバッグ表示中だけ測るGPUの経過時間です。**GPU render**は、`EXT_disjoint_timer_query_webgl2`非対応などで直近1秒に測定値がないと斜線になります。
- カメラの追従：追従モード、ドリー係数、ソースの高さを単位とするパン、動画の時刻（動画の再生中）、方位角と仰角（度）、角度の信頼度、描画カメラの位置が表示されます。モードは`off`、`position`、`position-and-angle`のいずれかで、追従の基準を取得しているあいだは`calibrating`になります。対応する動画のフレームを探すときは、動画の時刻を使ってください。
- **Pose: raw vs applied**（初期状態では折りたたみ）：MediaPipeの生のランドマークとVRMのボーンを描いた2つの棒人間で、ドラッグして回転できます。肩、ひじ、背骨、頭について、`raw`は最新の検出結果から書き込まれる回転、`app`はスムージング後に適用された回転を表します。どちらも単位は度で、背骨のヨーのゲインと、VRMのバージョンによる符号の補正を含みます。姿勢を止めると2つの値は一致していきます。これらの数値は表として表示され、agent-browserではページのテキストとして読み取れます。
- **Blendshapes**（初期状態では折りたたみ）：スムージング後の顔のブレンドシェイプのスコアをバーで表示します。

## 動画に出てこない顔のチャンネル {#face-channels-the-clips-do-not-show}

開発ビルド（`npm run dev`）で、ブラウザのコンソールに`window.animoviBlendshapes = { browInnerUp: 1 }`と入力すると、眉を上げた状態を試せます。MediaPipeが顔を検出したとき、指定した名前のスコアだけを置き換えます。元に戻すには`window.animoviBlendshapes = undefined`を設定します。

## タブがabout:blankのまま変わらない {#tabs-stuck-at-about-blank}

すべてのタブが`about:blank`に戻ってしまう場合は、`agent-browser doctor`を実行して、バージョンの不一致で残った古いデーモンのファイルを削除します。それでも直らなければ、`agent-browser doctor --fix`で修復できます。修復の一環としてChromeを再インストールすることがあります。
