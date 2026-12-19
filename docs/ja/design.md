# 設計

animoviは、Webカメラ1台とWebページ1つでVTuberの環境を作ります。カメラ映像から顔、上半身、手の動きを読み取り、VRMアバターを同じように動かします。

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

URLを開けばすぐに始められます。トラッキング、アバター、設定はすべてブラウザ内にあるため、インストールは不要で、カメラ映像もPCの外に出ません。配信では、[animoviをアプリとしてインストール](streaming.md)して、そのウィンドウをキャプチャできます。

## カメラ1台で上半身全体を追う {#one-camera-tracks-the-whole-upper-body}

顔、ひじ、手首、手が映るようにカメラを置きます。

## 動きに遅れずに追従するために {#track-10-times-a-second-draw-at-full-rate}

標準では毎秒10回までトラッキングし、画面の更新1回につき最大1回描画します。描画のたびに最新の姿勢へ近づき、一瞬見失っても初期姿勢に戻らず最後の姿勢を保ちます。

動きの遅れを減らすには[Smoothing](settings.md#smoothing)を下げます。動きがカクつくときは[Tracking FPS](settings.md#tracking-fps)と[Drawing FPS](settings.md#if-the-avatar-moves-in-steps-or-lags)を確認します。

## 視点があなたを追う {#the-view-follows-you}

カメラに近づいたり、カメラ映像の中で横に移動したりすると、カメラマンが追いかけるように、画面上のアバターも同じように大きくなったり移動したりします。[Follow position](settings.md#follow-position)は標準でオンです。カメラ自体が動いたときに視点を回す[Moving camera](settings.md#moving-camera)は、標準でオフです。カメラ自体が動いたのか、自分の頭や肩が回ったのかをanimoviが確実に見分けられないためです。

## どのVRMでも動き、表情が多いほど豊かに動く {#any-vrm}

まばたきや口の開きといった顔の動きごとに、アバターに[パーフェクトシンク](avatars/perfect-sync.md)の対応する表情があればそれを使います。ない場合は、VRM標準のまばたきと口の表情を使います。通常のVRMでもまばたきと口の動きは出せます。パーフェクトシンクの表情を持つアバターは、さらに眉、頬、唇も動きます。`happy`などの感情の表情は、有効なあいだ、まばたき、口の形、視線を止めてしまうことがあるため、animoviでは動かしません。
