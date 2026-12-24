# パーフェクトシンクを追加

VRMを書き出す前にUnityで表情を追加します。NDMF VRM Exporter 1.5.0以降の1.xが必要です。

## Unityで表情を追加する {#add-the-expressions-in-unity}

1. VRChat Creator Companionの **Settings → Packages → Add Repository** に `https://animovi.toki317.dev/vpm.json` を追加し、アバターのプロジェクトに **animovi Perfect Sync** を追加します。
2. アバターのルートで **VRM Export Description → ⋮ → Add Perfect Sync Expressions…** を選びます。

   ![Add Perfect Sync Expressions…を含むVRM Export Descriptionのメニュー](../../images/perfect-sync-menu.png)

3. 対応を確認して不要な行のチェックを外し、**Add N Expressions** を押します。

   ![フェイストラッキング対応アバターでの確認ウィンドウ。追加47件、見つからない5件](../../images/perfect-sync-window.png)

4. [VRMを書き出し](vrm-export.md)、animoviに読み込んで **Avatar** の **Perfect Sync** の件数を確認します。

### 追加した内容を変更する {#change-what-was-added}

**VRM Export Description → Custom** でブレンドシェイプを選び直すか、行を削除します。

![追加後のCustom表情](../../images/perfect-sync-custom.png)

フェイストラッキング用モジュールを追加したら **Add Perfect Sync Expressions…** を再実行します。削除した行を戻さないようにチェックを外します。

## フェイストラッキング用のブレンドシェイプがないアバター {#avatars-without-face-tracking-blendshapes}

名前が一致しないときは **Custom** で手作業で割り当てます。

1. ARKitの名前ごとにブレンドシェイプとウェイト（0〜100）を決めます。共用するとウェイトが加算されてメッシュが崩れることがあるため、低めにします。同じ頂点を二重に動かさないでください。
2. ARKitの名前ごとに **Custom** 表情を1つ追加し、**Expression Name** にその名前を入れます。**Base Type** は次のように選びます。
   - **BlendShape**：1つのシェイプをウェイト100で使う場合。そのシェイプを選びます。
   - **AnimationClip**：それ以外の場合。各ウェイトのキーを時刻0に打ったクリップを割り当てます。時刻0より後のキーは無視されます。

## 笑顔のまばたき {#smiling-blink}

笑顔の閉じ目を `EyeBlinkSmileLeft` と `EyeBlinkSmileRight` として[手作業で追加](#avatars-without-face-tracking-blendshapes)します。自動追加の一覧には出ません。

笑顔のまばたきには、左右別のまばたきの表情（`EyeBlinkLeft` と `EyeBlinkRight`、または `blinkLeft` と `blinkRight`）が必要です。両目共通の `blink` だけでは使えません。

片目でも使えれば **Avatar** に **smiling blink** と表示されます。

## VRMに必要なもの {#what-the-vrm-needs}

一部の表情だけでも使えます。表情ごとに次の設定が必要です。

- `jawOpen` などのARKit名。大文字と小文字の違いと `BlendShape.` の接頭辞は無視されます。
- 1つ以上のモーフターゲットのバインド。

`eyeLook*` の表情で目が動くのは、VRMの `lookAt` に、動かせる目のボーンも視線の表情（`lookLeft` など）もない場合だけです。
