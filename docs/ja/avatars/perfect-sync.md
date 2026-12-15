# パーフェクトシンクを追加

パーフェクトシンク対応のアバターは、`JawOpen`や`BrowInnerUp`など、カメラがトラッキングする顔の動きごとに1つの表情を持っています。animoviは、MediaPipeが検出した同じ名前の顔ブレンドシェイプのスコアを使ってこれらの表情を動かします。VRChatのアバターにフェイストラッキング用のブレンドシェイプがあれば、animovi Perfect SyncのUnityパッケージで、VRMを書き出す前にこれらの表情を追加できます。

同じようなボタンをNDMF VRM Exporter本体に追加するプルリクエストも出ています（[hkrn/ndmf-vrm-exporter#184](https://github.com/hkrn/ndmf-vrm-exporter/pull/184)）。今後のNDMF VRM Exporterのリリースに含まれたら、このパッケージの代わりにそのボタンを使えます。

## Unityで表情を追加する {#add-the-expressions-in-unity}

1. VCC（VRChat Creator Companion）で**Settings → Packages → Add Repository**を開き、`https://animovi.toki317.dev/vpm.json`を追加します。次に、アバターのプロジェクトに**animovi Perfect Sync**を追加します。このパッケージには、NDMF VRM Exporter 1.5.0以降の1.xが必要です。
2. アバターのルートで、**VRM Export Description**コンポーネントの **⋮** メニューを開き、**Add Perfect Sync Expressions…** を選びます。

   ![Add Perfect Sync Expressions…を含むVRM Export Descriptionのメニュー](../../images/perfect-sync-menu.png)

3. ウィンドウで、ARKitの52個の表情名と、それぞれに対応づけられたブレンドシェイプを確認します。不要な行のチェックを外し、**Add N Expressions**を押します。

   ![フェイストラッキング対応アバターでの確認ウィンドウ。追加47件、見つからない5件](../../images/perfect-sync-window.png)

4. [VRChatから書き出す](vrm-export.md)の手順でVRMを書き出します。animoviに読み込むと、設定パネルのAvatarブロックに「Perfect Sync」と、animoviが動かす表情の数が表示されます。

ウィンドウは、`JawOpen`のようなARKitの名前か、`EyeBlinkLeft`に対する`EyeClosedLeft`のようにVRCFaceTrackingのモジュールが使う名前で、各表情を対応づけます。大文字と小文字は区別しません。グレーの行には、その表情を追加しない理由が表示されます。アバターに左右共通の`MouthPress`や`NoseSneer`しかない場合は、`Assets/Perfect Sync/`にウェイト50%のアニメーションクリップが保存され、左右の表情で共有されます。

### 追加した内容を変更する {#change-what-was-added}

追加された行は、**VRM Export Description**コンポーネントの通常のCustom表情です。そのまま編集できます。

![追加後のCustom表情](../../images/perfect-sync-custom.png)

- 別のブレンドシェイプを使うには、該当の行でそのブレンドシェイプを選びます。
- 表情を外すには、その行を削除します。
- フェイストラッキングのモジュールを追加したあとで表情を追加するには、**Add Perfect Sync Expressions…** をもう一度実行します。ウィンドウはまだない表情だけを追加するので、以前に削除した行を戻したくない場合は、その行のチェックを外してください。

## フェイストラッキング用のブレンドシェイプがないアバター {#avatars-without-face-tracking-blendshapes}

アバターのブレンドシェイプが日本語名など別の名前の場合、ウィンドウでは追加できる表情が見つかりません。同じCustomの一覧で、手作業で表情を対応づけます。

1. ARKitの名前ごとに、1つ以上のブレンドシェイプと0〜100のウェイトを対応づけます。`JawOpen`と`MouthSmileLeft`の両方を口を開くシェイプに割り当てるなど、2つの表情が同じブレンドシェイプを使うと、ウェイトが足し合わされ、トラッキングが最大になったときにメッシュが崩れることがあります。そうしたウェイトは低めにし、ほかの表情に割り当てたブレンドシェイプと同じ頂点を動かすものも避けてください。
2. ARKitの名前ごとにCustom表情を1つ追加します。Expression NameにはARKitの名前を入れます。ブレンドシェイプ1つをウェイト100で使う場合は、Base TypeをBlendShapeにしてブレンドシェイプを選びます。それ以外の場合は、各ブレンドシェイプについて目標のウェイトのキーを時刻0に1つずつ打ったAnimationClipを作り、Base TypeをAnimationClipにしてそのクリップを割り当てます。NDMF VRM Exporterが読むのは時刻0以前のキーだけです。

## 笑顔のまばたき {#smiling-blink}

アニメ調の顔の`^^`のような、笑って目を閉じるブレンドシェイプがアバターにあれば、`EyeBlinkSmileLeft`と`EyeBlinkSmileRight`として追加してください。笑ったときは目を閉じることがよくありますが、この表情がないと、口元が笑っていても目は普通の閉じ方になります。

笑っているあいだ、animoviは笑顔の度合いに応じて、それぞれの目の閉じ方を、通常のまばたきの表情（`EyeBlinkLeft`/`EyeBlinkRight`、またはプリセットの`blinkLeft`/`blinkRight`）から`EyeBlinkSmileLeft`/`EyeBlinkSmileRight`へ切り替えます。どちらの表情でも、目の閉じ具合は同じです。両目共通のプリセット`blink`しかない目は普通の閉じ目のままです。このプリセットは両目を一緒に閉じるためです。

これらの名前はARKitの名前ではないので、**Add Perfect Sync Expressions…** のウィンドウには表示されず、ほかのVRMアプリでは無視されます。[フェイストラッキング用のブレンドシェイプがないアバター](#avatars-without-face-tracking-blendshapes)と同じ方法で、手作業で追加してください。少なくとも片方の目でこの表情が使えると、設定パネルのAvatarブロックに「smiling blink」と表示されます。

## VRMに必要なもの {#what-the-vrm-needs}

animoviは、次の両方を満たすカスタム表情を動かします。

- animoviがMediaPipeから読み取る51個のARKitの顔ブレンドシェイプのどれかと一致する名前。たとえば`eyeBlinkLeft`、`jawOpen`、`browInnerUp`です。大文字と小文字の違いと`BlendShape.`の接頭辞は無視するので、`EyeBlinkLeft`も`BlendShape.eyeBlinkLeft`も一致します。
- 1つ以上のモーフターゲットのバインド。

一部の表情だけでも動きます。animoviはチャンネルごとに代わりの表情を使うためです（[顔](index.md#face)）。VRMにLookAtの設定があれば、animoviは虹彩のランドマークから目を動かし、`eyeLook*`のカスタム表情は使いません。

カメラでは試しにくい顔のチャンネルを試すには、[動画に出てこない顔のチャンネル](../development/browser-testing.md#face-channels-the-clips-do-not-show)を参照してください。
