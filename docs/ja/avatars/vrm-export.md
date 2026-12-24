# VRChatから書き出す

VRChatのアバターを、[NDMF VRM Exporter](https://github.com/hkrn/ndmf-vrm-exporter)でVRM 1.0に書き出します。lilToonのアバターなら、トゥーン調の陰影、発光、PhysBoneがVRMでも保たれます。VRChat側のアバターは変わりません。

## 書き出す {#export}

1. VRChat Creator Companionで**Settings → Packages → Add Repository**を開き、`https://hkrn.github.io/vpm.json`を追加します。次に、アバターのプロジェクトに**NDMF VRM Exporter**を追加します。
2. アバターを[Tポーズ](index.md#rest-pose)にします。指以外のポーズは[UniVRM](https://github.com/vrm-c/UniVRM)で設定できます。
   1. アバターのルートを選び、**VRM0 > Export VRM 0.x...** を開きます。
   2. **T-Pose**を展開し、**Make T-Pose(unity internal)** を押します。もう一方の**Make T-Pose**は体も動かします。
   3. 書き出さずにウィンドウを閉じます。
   4. 曲がった指を伸ばし、シーンを保存します。
3. MA Bone ProxyのAs Child Keep World Poseモードで腕や手に付けたオブジェクトを確認します。Tポーズで腕が動いているため、それぞれボーン上の元の位置に戻します。戻さないと、VRChatでも位置がずれます。
4. アバターのルートに**VRM Export Description**コンポーネントを追加し、**Authors**を入力します。そのあと、コンポーネントを無効にします。有効なままだと、PlayやVRChatへのアップロードのたびにVRMが書き出されます。
5. 任意：眉、頬、唇も動かすには、[パーフェクトシンクを追加](perfect-sync.md)します。
6. 無効にした**VRM Export Description**コンポーネントで**Open NDMF Console to export VRM file**を押します。**Avatar platform**で`VRM 1.0 (NDMF VRM Exporter)`を選び、**Export**を押して保存先を選びます。

## VRMを調整する {#adjust-the-vrm}

| 問題 | 対処 |
|---|---|
| 目と口が動かない | [メッシュの回転をFBXに合わせる](#mesh-rotation) |
| トゥーン調の見た目が失われた | lilToonかMToon 1.0のマテリアルを使う。**VRM Export Description**のEnable PBR Compatible Conversionをオフにする。 |
| 帽子などをVRMに入れたくない | [MA Platform Filterで外す](#vrm-only-changes) |
| 虹彩が明るすぎる、または白飛びする | [発光を弱める](#glowing-parts) |

### メッシュの回転 {#mesh-rotation}

シーン上の各スキンメッシュのオブジェクトの回転を、FBXアセット内の同じオブジェクトの回転に合わせます。たとえば、`Body`の回転がFBXではX −90、シーンでは0のままだと、書き出したVRMでまばたきや口のシェイプキーを使ったときに、まぶたと唇が頭の中にめり込みます。VRChatではこの回転が無視されます。

### VRMだけに加える変更 {#vrm-only-changes}

オブジェクトにMA Platform Filterを追加し、プラットフォームを`com.github.hkrn.ndmf-vrm-exporter`にします。

- **Exclude**：オブジェクトをVRMから除外します。
- **Include**：オブジェクトをVRMにだけ残します。

このフィルターは、NDMF Consoleから書き出したときだけ有効になります。

### 発光 {#glowing-parts}

lilToonのEmission Fluorescenceを設定すると、明るい光の下で発光が弱まります。NDMF VRM Exporterではこの設定が反映されないため、VRMでは発光が最大の強さになります。VRMでだけ発光を半分にするには、次のようにします。

1. [TexTransTool](https://ttt.rs64.net/)を、VCCのリポジトリ`https://vpm.rs64.net/vpm.json`からインストールします。
2. アバターの配下に`VRM Emission`という名前のオブジェクトを追加し、[VRMだけに加える変更](#vrm-only-changes)のとおりにMA Platform Filterを**Include**にします。
3. `VRM Emission`に、発光するマテリアルごとにTexTransToolのMaterialModifierを1つ追加します。それぞれのEmission Colorに、lilToonの赤、緑、青の値を0.73倍した値を設定します。たとえば、1.414なら1.03です。

   色のアルファが1未満なら、さらにアルファ<sup>0.45</sup>を掛け、アルファを1にします。

発光を半分にする目安は、Emission Fluorescenceが0.75の場合です。明るい光の下でも虹彩の模様が残り、animoviで[Light](../settings.md#light)を下げると発光が目立ちます。

## 確認したバージョン {#tested-versions}

Unity 2022.3.22f1、VRChat SDK Avatars 3.10.6、NDMF 1.15.1、NDMF VRM Exporter 1.5.2、Modular Avatar 1.19.3、lilToon 2.4.1、TexTransTool 1.0.2、UniVRM 0.128.1。
