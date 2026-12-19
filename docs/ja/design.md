# 設計

<DesignFlow
  camera="Webカメラ"
  cdn="公開CDN"
  downloads="ランタイムとモデル"
  browser="ブラウザ内"
  tracking="トラッキング"
  avatar="VRMアバター"
  drawing="描画"
  capture="ウィンドウキャプチャ"
  streaming="配信ソフト"
  aria-label="カメラ映像はブラウザ内にとどまります。MediaPipeは公開CDNから取得したランタイムとモデルで動きを追跡します。配信ソフトが取り込むのはアバターを描画したウィンドウだけです。"
/>

## すべてがページ内で動く {#everything-runs-in-the-page}

カメラ映像はブラウザの外に出ません。配信には[アバターのウィンドウ](streaming.md)を使います。

## カメラ1台で上半身全体を追う {#one-camera-tracks-the-whole-upper-body}

顔、ひじ、手首、手が映るようにカメラを置きます。

## 動きに遅れずに追従するために {#track-10-times-a-second-draw-at-full-rate}

標準ではCPUの負荷を抑えるため、トラッキングの頻度を描画より低くしています。次のトラッキングまで、描画のたびにアバターを最新の姿勢へ近づけて動きを滑らかにします。

## 視点があなたを追う {#the-view-follows-you}

標準では[Follow position](settings.md#follow-position)が動きを追います。肩を回すと視点も回ることがあるため、カメラを固定するなら[Moving camera](settings.md#moving-camera)はオフのままにします。

## どのVRMでも動き、表情が多いほど豊かに動く {#any-vrm}

VRM標準の表情でまばたきや口の動きに対応します。[パーフェクトシンク](avatars/perfect-sync.md)で眉、頬、唇も動かせます。`happy`などの感情表情はまばたき、口、視線の動きを止めることがあるため使いません。
