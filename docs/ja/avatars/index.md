# アバター

VRM 0.xか1.xのアバター（`.vrm`か`.glb`）を使います。

[VRChatから書き出す](vrm-export.md) · [パーフェクトシンクを追加](perfect-sync.md)

## レストポーズ {#rest-pose}

<RestPose
  rest="レストポーズ"
  level="腕を水平にしたとき"
  t-pose="Tポーズ"
  a-pose="Aポーズ"
  aria-label="腕を水平にすると、Tポーズのアバターは腕が水平になります。Aポーズのアバターは腕が体側に約40°曲がりすぎて、両手が交差します。"
/>

指を伸ばした[Tポーズ](https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/tpose.md)で書き出します。曲がった指はそのままになります。

## 顔 {#face}

[設定](../settings.md#avatar)の **Import VRM** の上の行を確認します。

- **Perfect Sync** は使える表情の数です。足りないまばたきや口の動きには **preset blink**（`blinkLeft` と `blinkRight`、または `blink`）と **preset mouth**（`aa`、`ou`、`oh`）を使います。
- **smiling blink** には[左右別の表情](perfect-sync.md#smiling-blink)が必要です。
- **no gaze**：目を動かすには目のボーンか視線用の表情を追加します。
