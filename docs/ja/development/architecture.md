# アーキテクチャ

animoviは、カメラ映像の各フレームからランドマークを取り出し、ランドマークをボーンの回転に変え、その回転でアバターを描画します。このページでは、各段階をなぜその場所に配置しているのかを説明します。個々の定数や回避策の理由は、コード内の該当箇所のコメントに書いています。

```
メインスレッド                                 Web Worker
──────────────                                 ──────────
<video>（カメラ）
   │ createImageBitmap()
   └──────────── postMessage ─────────────────► MediaPipe Holistic Landmarker
                                                   │ ランドマークと顔のブレンドシェイプ
                                                   ▼
                                                推定器とソルバー:
                                                カメラ空間の目標値（TrackingFrame）
Engine.observe      ◄──── postMessage ────────────┘
   │ 最新のトラッキング目標値
   ▼
AvatarSceneの描画ループ（Three.js + three-vrm）、描画するフレームごとに:
   Engine.draw: カメラの追従、スムージング、ボーンの回転、表情
   vrm.update()、続いて描画
```

## 検出はワーカーで動かす {#detection-runs-in-a-worker}

トラッキングの処理時間のほとんどはMediaPipeの推論が占めており、ときどき40msまで跳ね上がります。メインスレッドで動かすと、そのあいだ描画が止まります。そのため、検出とソルバーはWeb Workerで動かします。GPUで失敗すると、[startPipeline](https://github.com/motoki317/animovi/blob/main/src/lib/tracking/controller.ts)はワーカーのCPU、メインスレッドのGPU、メインスレッドのCPUの順に切り替えます。ワーカー自体が失敗したときは、直接メインスレッドに切り替えます。これで、どのブラウザでもトラッキングが動き続けます。Dキーを押すと、現在使用中の経路と最後に切り替えた理由を表示できます。

## インバースキネマティクスを使わずにランドマークを回転に変える {#landmarks-become-rotations-without-inverse-kinematics}

1つのHolistic Landmarkerで、同じフレームの顔、ポーズ、手のランドマークが得られます。KalidoKit自体は非推奨になっているため、animovi独自のソルバーは、KalidoKitの手法にならいつつインバースキネマティクスを使わずにランドマークの向きからボーンの回転を求めます。MediaPipeのHolisticは頭の姿勢も、カメラがユーザーをどの位置から見ているかも返さないので、[推定器](https://github.com/motoki317/animovi/blob/main/src/lib/estimation/index.ts)がランドマークから頭の姿勢、位置、視点を求めます。

## エンジンはネイティブのホストと共有する {#the-engine-is-shared-with-native-hosts}

`Engine.observe`は検出結果を1つずつ受け取り、`Engine.draw`は描画するフレームごとに、カメラの追従、予測付きのスムージング、ボーンの回転、表情を更新します（検出が毎秒10回である理由は[設計](../design.md#track-10-times-a-second-draw-at-full-rate)で説明しています）。エンジンはブラウザの外でも動くので、[vutusi](https://github.com/kataomoi-zone/vutusi)のようなネイティブのホストも同じコードを使い、`observePhone`でiFacialMocapからiPhoneの顔のデータを渡せます。ブラウザはUDPを受信できないため、ブラウザ版はiFacialMocapを受信しません（[設計](../design.md#everything-runs-in-the-page)）。

## アバターはVRMの仕様に従う {#the-avatar-follows-the-vrm-spec}

ドライバーは、VRM 1.0が求めるTポーズをレストポーズと仮定します。ほかのVRMアプリも同じ前提に立っているためです。それ以外のレストポーズは補正しないので、VRMはTポーズで書き出す必要があります（[レストポーズ](../avatars/index.md#rest-pose)）。顔のチャンネルごとに、対応するパーフェクトシンクの表情を動かし、なければ標準のプリセットを動かします。`happy`などの感情のプリセットは動かしません。`block`のオーバーライドが、まばたき、口、視線を止めてしまうためです。VRMの表情のウェイトは足し算しかできないので、普通の閉じ目と笑顔の閉じ目へのまばたきの振り分けは、ルーター自身が計算します（[笑顔のまばたき](../avatars/perfect-sync.md#smiling-blink)）。

## 依存関係 {#dependencies}

| レイヤー | 選定 | 理由 |
|-------|--------|--------|
| フレームワーク | Next.js App Router | animoviが参考にしたオープンソースのWeb VTuberアプリであるVRM Studioが同じ構成を使っている。 |
| 3D | Three.jsと@pixiv/three-vrm | three-vrmはVRM 0.xと1.xを読み込め、Three.jsはBabylon.jsより軽い。 |
| トラッキング | @mediapipe/tasks-vision | 1つのHolistic Landmarkerで、顔、ポーズ、手のランドマークが得られる。 |
| 状態管理 | Zustand | persistミドルウェアで設定を`localStorage`に保存できる。 |

1.3.0は、顔のブレンドシェイプ付きのHolisticをGPUで動かせる最初のリリースです。新しいリリースをGPUで確認できるまで、`@mediapipe/tasks-vision`は1.3.0に据え置きます。アプリはインストール済みのパッケージと同じバージョンのWASMファイルをCDNから読み込むので、パッケージのバージョンは完全に固定しています。
