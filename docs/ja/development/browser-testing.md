# ブラウザでのテスト

手元の動画を使って、通常のブラウザまたは[agent-browser](https://github.com/vercel-labs/agent-browser) CLIでトラッキングをテストします。

## カメラの代わりに動画を流す {#feed-a-video-instead-of-the-camera}

動画とVRMは各自で用意します。`?footage=`パラメータを付けると、動画をループ再生してカメラのトラッキングパイプラインに流せます。

1. 人物が映った動画を、`public/__perf_footage.*`に一致する名前で`public/`にコピーします。このパターンはGitとDockerの無視対象です。
2. `npm run dev`を実行して`http://localhost:3000`を開き、**Import VRM** でVRMを読み込みます。agent-browserでは`agent-browser upload '[data-testid="vrm-file-input"]' <.vrmファイルのパス>`を実行します。
3. `/?footage=/<ファイル名>`（例：`/?footage=/__perf_footage.mp4`）を開きます。アプリは最後に使ったVRMを復元します。`/?footage=1`は`/?footage=/__perf_footage.webm`の省略形です。

Pキーを押すと、処理段階ごとの時間を表示します。比較するときは毎回同じ動画を使ってください。単色など人物が映っていない動画では、アバターはレストポーズのままになるため、カメラのないマシンでスクリーンショットを撮るのに向いています。

## ボーンの回転を確認する {#check-bone-rotations}

Sキーを押すと棒人間の表示が出ます。肩、ひじ、背骨、頭について、`raw`は最新の検出結果から書き込まれる回転、`app`はスムージング後に適用された回転を表します。どちらも単位は度で、背骨のヨーのゲインと、VRMのバージョンによる符号の補正を含みます。姿勢を止めると2つの値は一致していきます。agent-browserでは、この表をページのテキストとして読み取れます。

## トラッキングとカメラの追従を調べる {#inspect-tracking-and-camera-follow}

Dキーを押すとトラッキングのデバッグ表示が出ます。トランスポート、デリゲート、ランドマーカー、最後のフォールバックの理由を確認できます。ほかにも、検出数、スムージング後の顔のブレンドシェイプ（初期状態では折りたたみ）、適用した頭と背骨の回転、MediaPipeがポーズを検出したときの生の手首のランドマークが表示されます。

**Debug** の1行目には、追従モード、ドリー係数、ソースの高さを単位とするパン、動画の時刻（動画の再生中）、方位角と仰角（度）、角度の信頼度、描画カメラの位置が表示されます。モードは`off`、`position`、`position-and-angle`のいずれかで、追従の基準を取得しているあいだは`calibrating`になります。動画の時刻を使って、対応するフレームを探してください。

## 動画に出てこない顔のチャンネル {#face-channels-the-clips-do-not-show}

開発ビルド（`npm run dev`）で、ブラウザのコンソールに`window.animoviBlendshapes = { browInnerUp: 1 }`と入力すると、眉を上げた状態を試せます。MediaPipeが顔を検出したとき、指定した名前のスコアだけを置き換えます。元に戻すには`window.animoviBlendshapes = undefined`を設定します。

## タブがabout:blankのまま変わらない {#tabs-stuck-at-about-blank}

すべてのタブが`about:blank`に戻ってしまう場合は、`agent-browser doctor`を実行して、バージョンの不一致で残った古いデーモンのファイルを削除します。それでも直らなければ、`agent-browser doctor --fix`で修復できます。修復の一環としてChromeを再インストールすることがあります。
