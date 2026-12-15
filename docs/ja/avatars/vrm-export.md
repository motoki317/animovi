# VRChatから書き出す

次の手順で、[NDMF VRM Exporter](https://github.com/hkrn/ndmf-vrm-exporter)を使ってVRChatのアバターをVRM 1.0に書き出します。書き出したVRMは、アバターのトゥーン調の陰影、光る部分、PhysBoneを保ち、animoviに必要なTポーズのレストポーズになります（[レストポーズ](index.md#rest-pose)）。どの手順もInspectorのコンポーネントと既存のエディタ機能だけを使い、VRChatでのアバターは変わりません。フェイストラッキング用の表情を追加するには、[パーフェクトシンクを追加](perfect-sync.md)の手順も行ってください。

この手順は、Unity 2022.3.22f1、VRChat SDK Avatars 3.10.6、NDMF 1.15.1、NDMF VRM Exporter 1.5.0、Modular Avatar 1.19.3、lilToon 2.4.1、TexTransTool 1.0.2、UniVRM 0.128.1で確認しています。

## 書き出しの準備 {#set-up-the-export}

1. lilToonのマテリアルを使っているアバターを用意します。NDMF VRM ExporterがMToonに変換するのは、lilToonとMToon 1.0のマテリアルだけです。UniVRM 0.xのアバターのMToonシェーダーを含め、ほかのシェーダーは通常のglTF PBRマテリアルになり、トゥーン調の見た目が失われます。
2. アバターをTポーズにして、シーンを保存します。NDMF VRM Exporterは、シーン上のアバターのポーズをレストポーズとして書き出します。

   [UniVRM](https://github.com/vrm-c/UniVRM)でTポーズにするには、アバターのルートを選び、**VRM0 > Export VRM 0.x...** を開いて**T-Pose**を展開し、**Make T-Pose(unity internal)** を押します。そのあと、書き出さずにウィンドウを閉じます。このボタンはUnityのEnforce T-Poseを実行し、Tポーズから外れているボーンだけを回転させます。**Make T-Pose**は使わないでください。体ごと動かすので、VRChat向けのビルドでMA Bone Proxyが取り付けるオブジェクトの位置がずれます。

   Tポーズにしたあと、As Child Keep World Poseモードで腕や手にオブジェクトを取り付けているMA Bone Proxyをすべて確認します。MAはこれらのオブジェクトをシーン上の位置で取り付けるので、それぞれ対象のボーン上の元の位置に戻してください。戻さないと、VRChatでもオブジェクトがずれた位置に付きます。ロックモードがBase → MergedのMA Merge Armatureで統合した衣装は、自動で腕に追従します。VRChatのアニメーターがすべてのHumanoidボーンを動かすので、シーン上のポーズを変えても、VRChatでそれ以外に変わるものはありません。

   **Make T-Pose(unity internal)** は指をそのままにするので、曲がった指はanimoviでも曲がったままです。
3. スキンメッシュのオブジェクトは、FBXが指定する回転のままにします。シーン上の各スキンメッシュのオブジェクトの回転を、FBXアセット内の同じオブジェクトと比べて、一致させてください。NDMF VRM Exporter 1.5.0は、頂点の位置をメッシュオブジェクトの現在の軸で書き出しますが、シェイプキーのオフセットはFBXがメッシュを保存したときの軸で書き出します。この2つが違うと、VRMのすべてのシェイプキーが頂点を間違った方向に動かします。たとえば、FBXでは`Body`の回転がX −90で、プレハブでは0になっている場合、まばたきと口のシェイプキーがまぶたと唇を頭の中に押し込み、animoviで目と口が動きません。VRChatはスキンメッシュのオブジェクトの回転を無視するので、この変更はVRChatでのアバターに影響しません。
4. アバターのルートにVRM Export Descriptionコンポーネントを追加し、無効にします。このコンポーネントが有効だと、Playのたびに、またVRChatにアップロードするたびに、`Assets/NDMF VRM Exporter/<scene name>/<avatar name>.vrm`にもVRMが書き出されます。このビルドはVRChatのプラットフォーム向けなので、MA Platform FilterがVRM専用のオブジェクトを外し、Excludeを指定したオブジェクトを残してしまいます。
5. **VRM Export Description**のEnable PBR Compatible Conversionはオフのままにします。オンにすると、PBRに近い機能を使うlilToonのマテリアルが、MToonではなくglTF PBRマテリアルとして書き出されます。バージョン1.4.0ではこのオプションが標準でオンになり、1.4.0で保存したコンポーネントは1.5.0にアップグレードしてもオンのままです。
6. VRMだけに加える変更には、MA Platform Filterを使います。プラットフォームを`com.github.hkrn.ndmf-vrm-exporter`に設定します。Excludeは、VRChatだけでかぶる帽子のように、オブジェクトをVRMから外します。Includeは、次の2つの節のように、オブジェクトをVRMにだけ残します。MA Platform Filterが働くのは、NDMF Consoleで書き出したときだけです。
7. 上の準備と、アバターに当てはまる以下の節の作業を終えたら、エクスポーターの[使い方](https://github.com/hkrn/ndmf-vrm-exporter/blob/main/docs~/usage.md)の「使い方その２」のとおりにNDMF Consoleで書き出します。アバターのプラットフォームに`VRM 1.0 (NDMF VRM Exporter)`を選び、Exportを押します。

## 光る部分 {#glowing-parts}

lilToonのEmission Main Strengthは、メインテクスチャの色をどれだけ発光に乗せるかを決めます。強さが1なら、光る虹彩はそれぞれの色で光ります。一方、NDMF VRM Exporterは発光を1 − Emission Main Strength倍にするので、強さが1だとVRMには発光がなくなります。

発光を残すには、[TexTransTool](https://ttt.rs64.net/)をVCCのリポジトリ`https://vpm.rs64.net/vpm.json`からインストールします。次に、`VRM Emission`という名前のVRM専用オブジェクト（MA Platform Filter、Include）を追加し、次のTexTransToolのコンポーネントを付けます。

- TextureBlender（Mulモード、発光マスクごとに1つ）：マスクにマテリアルのメインテクスチャを乗算し、VRMの発光テクスチャにメインテクスチャの色を乗せます。ビルド時、TextureBlenderは対象のテクスチャ（マスク）を、それを使うすべてのマテリアルで置き換えます。そのため、同じマスクを共有するマテリアルには、TextureBlenderが1つあれば十分です。
- MaterialModifier（マテリアルごとに1つ）：Emission Main Strengthを0に、Emission Colorを、lilToonが暗い光の下で見せる強さに設定します。lilToonのEmission Fluorescenceは、光が明るいほど発光を弱めます。Fluorescenceが0.75のとき、lilToonは明るい光では発光色の4分の1を、0.2〜0.5の光では約半分を表示します。VRMの発光の強さは光の強さによらず一定なので、肌に対して発光が見える程度の強さとして、発光色の半分を使ってください。発光色のアルファが1未満の場合は、lilToonが発光をアルファ倍するので、アルファも掛けます。NDMF VRM ExporterはEmission ColorをsRGBとして読んでリニアに変換するので、目標のリニア値をsRGBに変換してから入力してください。たとえば、Fluorescence 0.75でlilToonのEmission Colorが1.414なら、リニア値は0.707で、入力する値は0.858です。

MToonは発光をライティングの後で加えるので、animoviでは[Light](../settings.md#light)を下げると発光が見えます。

## Gravity Falloffを使うPhysBone {#physbones-with-gravity-falloff}

NDMF VRM Exporter 1.5.0は、PhysBoneのGravity Falloffの設定を無視します（[hkrn/ndmf-vrm-exporter#182](https://github.com/hkrn/ndmf-vrm-exporter/issues/182)）。VRChatでは、Gravity Falloffが1だと、ボーンがレストポーズにあるあいだ重力がかかりません。そのため、VRChatでは立っている耳が、VRMでは垂れ下がります。

エクスポーターがGravity Falloffを変換するようになるまでは、影響を受けるPhysBoneごとに次の回避策をとってください。

- VRM Export DescriptionのExcluded Spring Bonesに、それらのPhysBoneを持つオブジェクトを登録します。エクスポーターは、登録したオブジェクトにあるPhysBoneをすべて書き出しません。VRChatのビルドはこの一覧を無視します。
- `VRM PhysBones`という名前のVRM専用オブジェクト（MA Platform Filter、Include）を追加し、それらのPhysBoneのコピーをGravityを0にして持たせます。

コピーしたPhysBoneは、元のPhysBoneをあとから編集しても反映されません。エクスポーターがGravity Falloffを変換するようになったら、コピーとExcluded Spring Bonesの登録を削除してください。
