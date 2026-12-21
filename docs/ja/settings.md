# 設定

**P** キーでパネルの表示を切り替えます。設定はブラウザに保存されます。

## Avatar

<img src="../images/settings-avatar.webp" width="299" alt="顔の対応状況の行、Import VRMボタン、保存済みアバター1体を表示したAvatarブロック">

### Import VRM

[アバター](avatars/)（`.vrm`か`.glb`、VRM 0.xか1.x）を選びます。[顔の対応状況を確認](avatars/#face)。

### Avatar gallery

サムネイルで切り替え、**X** で削除します。次回は最後に使ったアバターで開きます。保存は10体までで、11体目を読み込むと最も長く使っていないアバターが消えます。

## Tracking

### Smoothing

0〜0.9、標準は0.7。上げると揺れが減り、動きが遅れます。0でオフ。表情と視線には影響しません。

### Face Tracking

標準でオンです。頭の動き、表情、視線を追います。

### Pose Tracking

標準でオン。腕が下がらないようにひじと手首を映します。**Hand Tracking** がオフでも手首は動きます。

### Hand Tracking

標準でオン。指の曲げ伸ばしと開き具合を追います。

### Tracking FPS

5〜20 fps、標準は10。下げるとCPU負荷が減り、姿勢の更新間隔が長くなります。

### Drawing FPS

標準では **Match display refresh rate** がオンです。オフにすると15〜120 fpsで指定できます（初期値60）。

#### アバターの動きがカクつく、遅れるとき {#if-the-avatar-moves-in-steps-or-lags}

[デバッグ表示でGPUの負荷を確認します](#debug-view)。

## Camera

ドラッグで回転 · スクロールでズーム · 右ドラッグで平行移動

### Height

−1.5〜0.5、標準は0.2（レストポーズでの腰から頭までの長さ）。視点を上下に動かします。

### Distance

0.8〜6、標準は3.4（単位は**Height**と同じ）。視点を近づけたり遠ざけたりします。

### Follow position

標準でオン。左右の動きとカメラからの距離に合わせて表示位置と大きさが変わります。

### Moving camera

標準でオフ。**Follow position** がオンのときにカメラの動きに合わせて視点を回します。頭や肩を回しても視点が回ることがあります。

### Position smoothing

0〜1秒、標準は0.30秒。位置が追従するまでの遅れです。0ですぐに追従します。

### Angle smoothing

0〜2秒、標準は0.80秒。**Moving camera**の回転が追従するまでの遅れです。0ですぐに回転します。

### Recenter (R)

**R** キーか **Recenter** で今の位置を中心にします。

### Reset view

視点を標準の、頭から胸までが映る構図に戻します。

## Lighting

### Light

0〜2、標準は1。太陽光の明るさを設定します。

### Ambient

0〜1、標準は0。影になった部分を明るくします。

### Sun yaw

−180°〜180°、標準は−55°。太陽の向きを変えます。

### Sun pitch

−30°〜90°、標準は40°。太陽の高さを変えます。

### Shadows

0〜1、標準は0.5。影の濃さを設定します。0で影が消えます。

### Ambient occlusion

0〜1、標準は0（オフ）。しわや隅を暗くします。

## Background

### Solid Color

色を選びます。[クロマキー](streaming.md)には緑のプリセットを使えます。

### Transparent (OBS)

[OBSのブラウザソース](streaming.md#browser-source-in-obs)向けに、背景を透明にします。

### Image

**Upload Background Image**でファイルを選びます。選んだ画像はこのブラウザに保存され、再読み込みやブラウザの再起動後も使えます。別の画像を選ぶと、保存した画像が置き換わります。

## デバッグ表示 {#debug-view}

**D** キーを押すか **Debug (D)** をクリックします。

![デバッグ表示のDraw skips/sとGPU render](../images/debug.webp)

**GPU busy** が0より大きいか、**GPU render** のバーが赤いときは、次の順に試します。

1. [Ambient occlusion](#ambient-occlusion)を0にします。
2. まだ遅れるなら[Shadows](#shadows)を0にします。

## キーボードショートカット {#keyboard-shortcuts}

| キー | 動作 |
|-----|--------|
| P | 設定パネルの表示と非表示を切り替える |
| R | **Follow position**の基準を現在の位置に取り直す |
| D | [デバッグ表示](#debug-view)を切り替える |
