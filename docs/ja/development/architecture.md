# アーキテクチャ

animoviは、カメラ映像の各フレームからランドマークを取り出し、ランドマークをボーンの回転に変え、その回転でアバターを描画します。このページでは、各段階をなぜその場所に配置しているのかと、コードを変えるときに守るべき制約を説明します。個々の定数や回避策の理由は、コード内の該当箇所のコメントに書いています。

```
Main thread                          Web Worker
-----------                          ----------
<video>（カメラ）
   | createImageBitmap()
   +---------- postMessage --------> MediaPipe Holistic Landmarker
                                       | ランドマークと顔のブレンドシェイプ
                                       v
                                     推定器とソルバー:
                                     カメラ空間の目標値（TrackingFrame）
Engine.observe <-- postMessage --------+
   | 最新のトラッキング目標値
   v
AvatarSceneの描画ループ（Three.js + three-vrm）、描画するフレームごとに:
   Engine.draw: カメラの追従、スムージング、ボーンの回転、表情
   vrm.update()、続いて描画
```

## 検出はワーカーで動かす {#detection-runs-in-a-worker}

トラッキングの処理時間のほとんどはMediaPipeの推論が占めており、ときどき40msまで跳ね上がります。メインスレッドで動かすと、そのあいだ描画が止まります。そのため、検出とソルバーはWeb Workerで動かします。GPUで失敗すると、[startPipeline](https://github.com/motoki317/animovi/blob/main/src/lib/tracking/controller.ts)はワーカーのCPU、メインスレッドのGPU、メインスレッドのCPUの順に切り替えます。ワーカー自体が失敗したときは、直接メインスレッドに切り替えます。これで、ワーカーやGPUが動かないブラウザでもトラッキングが動き続けます。Dキーを押すと、現在使用中の経路と最後に切り替えた理由を確認できます。

## トラッキングを優先する理由 {#why-tracking-goes-first}

描画がGPUを占有すると、同じGPUを使うトラッキングが遅れます。そのため画面の更新ごとに、描画より先にトラッキングを試みます。古い動きを追わないよう、画像はため込まず、前の処理が終わってから最新の1枚だけを送ります。

WebGLのフェンスで前の描画が未完了とわかれば、待たずに描画を見送ります。

## ランドマークを回転に変える {#landmarks-become-rotations}

MediaPipeのHolisticは、頭の姿勢も、カメラがユーザーをどの位置から見ているかも返しません。そのため、[推定器](https://github.com/motoki317/animovi/blob/main/src/lib/estimation/index.ts)がランドマークから頭の姿勢、位置、視点を求めます。

腕にはインバースキネマティクスを使います。MediaPipeは手首の奥行きを過大に見積もることがあり、そのままでは上げた手がカメラに向かって突き出てしまうためです。インバースキネマティクスで、アバター自身の腕が届く範囲で、映像に映った位置に手首を合わせます。この計算には読み込んだアバターの腕の長さが必要なので、ワーカーではなくエンジンで行います。

## エンジンはネイティブのホストと共有する {#the-engine-is-shared-with-native-hosts}

`Engine.observe`は検出結果を1つずつ受け取り、`Engine.draw`は描画するフレームごとに、カメラの追従、スムージング、ボーンの回転、表情を更新します（標準で毎秒10回検出する理由は[設計](../design.md#track-10-times-a-second-draw-at-full-rate)で説明しています）。エンジンはブラウザの外でも動くので、[vutusi](https://github.com/kataomoi-zone/vutusi)のようなネイティブのホストも同じコードを使い、`observePhone`でiFacialMocapからiPhoneの顔のデータを渡せます。ブラウザ版はiFacialMocapを受信できません（[設計](../design.md#everything-runs-in-the-page)）。

## アバターはVRMの仕様に従う {#the-avatar-follows-the-vrm-spec}

ドライバーは、ほかのVRMアプリと同じく、VRM 1.0が求めるTポーズをレストポーズとみなし、それ以外のレストポーズは補正しません（[レストポーズ](../avatars/index.md#rest-pose)）。VRMの表情のウェイトは足し算しかできないので、普通の閉じ目と笑顔の閉じ目へのまばたきの振り分けは、表情ルーター自身が計算します（[笑顔のまばたき](../avatars/perfect-sync.md#smiling-blink)）。

## 依存関係 {#dependencies}

| レイヤー | 選定 | 理由 |
|-------|--------|--------|
| フレームワーク | Next.js App Router | animoviが参考にしたオープンソースのWeb VTuberアプリであるVRM Studioが同じ構成を使っている。 |
| 3D | Three.jsと@pixiv/three-vrm | three-vrmはVRM 0.xと1.xを読み込め、Three.jsはBabylon.jsより軽い。 |
| トラッキング | @mediapipe/tasks-vision | 1つのHolistic Landmarkerで、顔、ポーズ、手のランドマークが得られる。 |
| 状態管理 | Zustand | persistミドルウェアで設定を`localStorage`に保存できる。 |

`@mediapipe/tasks-vision`を1.5.0より新しいバージョンに更新する前に、GPUでHolisticを動かして顔のブレンドシェイプが得られることを確認してください。アプリはインストール済みのパッケージと同じバージョンのWASMファイルをCDNから読み込むので、パッケージのバージョンは完全に固定しています。

Three.jsは0.187.0を使っています。アバターの陰影に使う`GTAOPass`が[Three.js 0.188.0で削除された](https://github.com/mrdoob/three.js/pull/36077)ためです。
