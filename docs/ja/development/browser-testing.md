# ブラウザでのテスト

ブラウザか[agent-browser](https://github.com/vercel-labs/agent-browser)で手元の動画を使います。

## カメラの代わりに動画を流す {#feed-a-video-instead-of-the-camera}

1. 人物が映った動画を、`public/__perf_footage.*`に一致する名前で`public/`にコピーします。このパターンはGitとDockerの無視対象です。
2. `npm run dev`を実行して`http://localhost:3000`を開き、**Import VRM**でVRMを読み込みます。agent-browserでは`agent-browser upload '[data-testid="vrm-file-input"]' <.vrmファイルのパス>`を実行します。
3. `/?footage=/<ファイル名>`（例：`/?footage=/__perf_footage.mp4`）を開きます。アプリは最後に使ったVRMを復元します。`/?footage=1`は`/?footage=/__perf_footage.webm`の省略形です。

比較には同じ動画を使います。レストポーズの撮影には単色の動画を使います。

## デバッグ表示を読む {#read-the-debug-view}

**D**キーを押します。動画をループ再生しながら、[GPUの負荷](../settings.md#debug-view)を確認します。

- **姿勢の抜け**：**results/s**より**new poses drawn/s**が少なければ、**replaced before draw/s**で描画前に上書きされた回数を確認します。
- **遅れ**：**Request to result**と**Pose age at draw**の差で、トラッキング後の遅れを確認します。**GPU render**はデバッグ表示中だけ測定します。
- **姿勢のずれ**：動画の時刻でフレームを合わせ、**Pose: raw vs applied**を開いてドラッグで回転します。静止時の角度`raw`と補正後の`app`を比べます。
- **表情**：**Blendshapes**でスムージング後のスコアを確認します。

## 動画に出てこない顔のチャンネル {#face-channels-the-clips-do-not-show}

`npm run dev`で顔が映っているときに、コンソールで`window.animoviBlendshapes = { browInnerUp: 1 }`を実行すると眉が上がります。`window.animoviBlendshapes = undefined`で解除します。

## タブがabout:blankのまま変わらない {#tabs-stuck-at-about-blank}

`agent-browser doctor`を実行します。直らなければ`agent-browser doctor --fix`を試します。Chromeが再インストールされることがあります。
