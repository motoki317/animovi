# アバター

animoviは、`.vrm`または`.glb`ファイルからVRM 0.xまたは1.xのアバターを読み込みます。ほとんどのVRMアバターはそのまま使えます。このページでは、animoviがファイルから読み取る内容を説明します。動きがおかしいアバターの原因を確認するときに参照してください。

アバターを用意するには、次のページを参照してください。

- [VRChatから書き出す](vrm-export.md)：VRChatのアバターを、animoviで使えるVRMに変換します。
- [パーフェクトシンクを追加](perfect-sync.md)：animoviで眉、頬、唇を動かすための表情を追加します。

## レストポーズ {#rest-pose}

<RestPose
  rest="レストポーズ"
  level="腕を水平にしたとき"
  t-pose="Tポーズ"
  a-pose="Aポーズ"
  aria-label="腕を水平にすると、Tポーズのアバターは腕が水平になります。Aポーズのアバターは腕が体側に約40°曲がりすぎて、両手が交差します。"
/>

animoviは、VRM 1.0の仕様どおり、アバターのレストポーズが腕を水平に伸ばしたTポーズであることを前提にしています（[VRM T-pose](https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/tpose.md)）。animoviは各ボーンをレストポーズを基準に回転させるためです。レストポーズで指が曲がっていると、手を開いても指は曲がったままです。

## 顔 {#face}

animoviは、左目のまばたきやあごなど、顔をチャンネルごとに動かします。チャンネルごとに、対応する[パーフェクトシンクの表情](perfect-sync.md)があればそれを使い、なければVRM標準のまばたきの表情（`blinkLeft`と`blinkRight`、または`blink`）と口の表情（`aa`、`ou`、`oh`）を使います。眉など、ほかのチャンネルには代わりの表情がありません。`happy`などの感情表情は動かしません（[理由](../design.md#any-vrm)）。

[設定パネル](../settings.md#avatar)のAvatarブロックには、animoviがアバターから検出した対応状況が「Perfect Sync 16 · bone gaze」のように表示されます。

- Perfect Sync N：animoviが動かすパーフェクトシンクの表情の数。
- preset blink：パーフェクトシンクの表情がないまばたきのチャンネルは、VRM標準のまばたきの表情を使います。
- preset mouth：パーフェクトシンクの表情がない口のチャンネルは、`aa`、`ou`、`oh`を使います。
- smiling blink：アバターに笑顔用の閉じ目の表情があります（[笑顔のまばたき](perfect-sync.md#smiling-blink)）。
- bone gaze、preset gaze、custom gaze：目を動かす方法を示します。それぞれ目のボーンを回転させる方法、VRMのLookAt表情を使う方法、アバター独自の視線用表情を使う方法です。
- no gaze：アバターに目を動かす手段がありません。
