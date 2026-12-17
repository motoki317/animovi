# 開発

この章はコントリビューター向けです。animoviの動かし方とテスト方法を説明します。コードがなぜこの形になっているかは[アーキテクチャ](architecture.md)で説明しています。

## animoviを手元で動かす {#run-animovi-yourself}

リポジトリのルートで依存関係をインストールしてNext.jsを起動し、`http://localhost:3000`を開きます。

```bash
npm install
npm run dev
```

Service Workerは本番ビルド（`npm run build`のあとに`npm start`、または`docker build -t animovi . && docker run --rm -p 3000:3000 animovi`）でのみ登録されます。

## テスト {#test}

CIは`npm test`（Vitest）、`npm run typecheck`、`npm run build`を実行します。`npm run test:e2e`は、[tests/e2e/](https://github.com/motoki317/animovi/tree/main/tests/e2e)にあるPlaywrightのテストを、ポート3000の開発サーバーに対して実行します。ユニットテストは対象のソースと同じディレクトリに置きます（`foo.ts`と`foo.test.ts`）。テストの要件は[AGENTS.md](https://github.com/motoki317/animovi/blob/main/AGENTS.md)に従ってください。動画の再生とデバッグ表示については[ブラウザでのテスト](browser-testing.md)を参照してください。

## ドキュメント {#docs}

このサイトは`docs/`から[VitePress](https://vitepress.dev)でビルドします。`docs/`で`npm ci && npm run dev`を実行するとプレビューできます。`docs/`での`npm run build`はリンク切れがあると失敗します。リポジトリのルートで`docker run --rm -p 8080:80 $(docker build -q -f docs/Dockerfile .)`を実行すると、公開用のサイトを`http://localhost:8080`で配信します。ページの書き方の決まりは、各ページに必要な日本語版も含めて[AGENTS.md](https://github.com/motoki317/animovi/blob/main/AGENTS.md#docs)にあります。

## Unityパッケージ {#unity-package}

Unityパッケージ`unity/dev.toki317.animovi.perfect-sync`が **Add Perfect Sync Expressions…** を提供します（[パーフェクトシンクを追加](../avatars/perfect-sync.md)）。このパッケージのテストは、Unityエディタを使わずに対応づけのコードをコンパイルして確認します。.NET 10 SDKがある場合は`dotnet test unity/dev.toki317.animovi.perfect-sync/Tests~`を、Nixを使う場合は`nix run nixpkgs#dotnet-sdk_10 -- test unity/dev.toki317.animovi.perfect-sync/Tests~`を実行します。CIでは[Perfect Sync checks](https://github.com/motoki317/animovi/blob/main/.github/workflows/perfect-sync.yml)が実行します。

Unity上でパッケージをテストするには、NDMF VRM Exporterを入れたUnity 2022.3のアバタープロジェクトにパッケージをインストールします。次に、`Packages/manifest.json`の`testables`に`dev.toki317.animovi.perfect-sync`を追加し、Test RunnerのEditModeタブで`Animovi.PerfectSync.Editor.Tests`を実行します。

### バージョンをリリースする {#release-a-version}

1. `unity/dev.toki317.animovi.perfect-sync/package.json`の`version`を上げます。`public/vpm.json`の`packages["dev.toki317.animovi.perfect-sync"].versions[<version>]`に同じマニフェストを追加し、`url`を`https://github.com/motoki317/animovi/releases/download/perfect-sync-v<version>/dev.toki317.animovi.perfect-sync-<version>.zip`にします。`node scripts/check-vpm.mjs`を実行して、`public/vpm.json`が`package.json`と一致し、リリースのzipのURLが正しいことを確かめます。
2. 変更をマージしたら、マージしたコミットに`perfect-sync-v<version>`のタグを付けてプッシュします。Publish Perfect SyncワークフローがパッケージのzipをGitHubリリースに添付し、VCCはhttps://animovi.toki317.dev/vpm.json からリスティングを読みます。

リリース済みのzipは置き換えないでください。VCCは一度ダウンロードしたバージョンをキャッシュしていることがあるため、変更はすべて新しいバージョンとして出します。
