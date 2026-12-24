# 開発

コードがこの構成になっている理由は、[アーキテクチャ](architecture.md)で説明しています。

## animoviを手元で動かす {#run-animovi-yourself}

リポジトリのルートで依存関係をインストールし、Next.jsを起動して`http://localhost:3000`を開きます。

```bash
npm install
npm run dev
```

Service Workerは本番ビルド（`npm run build`のあとに`npm start`、または`docker build -t animovi . && docker run --rm -p 3000:3000 animovi`）でのみ登録されます。

## テスト {#test}

CIは次のすべてを実行します。

```bash
npm test           # Vitest。foo.tsの隣にfoo.test.tsを置く
npm run typecheck
npm run build
npx playwright install chromium   # 初回だけ
npm run test:e2e   # Playwright。先に`npm run dev`を止める
```

変更内容ごとにどのコマンドが必要かは[AGENTS.md](https://github.com/motoki317/animovi/blob/main/AGENTS.md)にあります。カメラの代わりに動画でトラッキングを試す方法は、[ブラウザでのテスト](browser-testing.md)を参照してください。

## ドキュメント {#docs}

この[VitePress](https://vitepress.dev)サイトは、`docs/`で次のコマンドを実行してプレビューできます。

```bash
npm ci
npm run dev
npm run build   # リンク切れがあると失敗する
```

公開時と同じ形で配信するには、リポジトリのルートで次を実行し、`http://localhost:8080`を開きます。

```bash
docker run --rm -p 8080:80 $(docker build -q -f docs/Dockerfile .)
```

ページの書き方の決まりは[AGENTS.md](https://github.com/motoki317/animovi/blob/main/AGENTS.md#docs)にあります。どのページにも日本語版が必要です。

## Unityパッケージ {#unity-package}

`unity/dev.toki317.animovi.perfect-sync`は[Add Perfect Sync Expressions…](../avatars/perfect-sync.md)を提供します。CIは、ブレンドシェイプと表情を対応づけるコードをテストします。同じテストをUnityなしで実行するには、次のコマンドを使います。

```bash
dotnet test unity/dev.toki317.animovi.perfect-sync/Tests~
# .NET SDKがない場合
nix run nixpkgs#dotnet-sdk_10 -- test unity/dev.toki317.animovi.perfect-sync/Tests~
```

Unityでテストする手順は次のとおりです。

1. NDMF VRM Exporterを入れたUnity 2022.3のアバタープロジェクトに、パッケージをインストールします。
2. `Packages/manifest.json`の`testables`に`dev.toki317.animovi.perfect-sync`を追加します。
3. Test RunnerのEditModeタブで`Animovi.PerfectSync.Editor.Tests`を実行します。

### バージョンをリリースする {#release-a-version}

1. `unity/dev.toki317.animovi.perfect-sync/package.json`の`version`を上げます。
2. `public/vpm.json`の`packages["dev.toki317.animovi.perfect-sync"].versions[<version>]`に、同じマニフェストを追加します。`url`は`https://github.com/motoki317/animovi/releases/download/perfect-sync-v<version>/dev.toki317.animovi.perfect-sync-<version>.zip`にします。
3. `node scripts/check-vpm.mjs`で両方のファイルを確認し、変更をマージします。マージすると`vpm.json`も公開されます。
4. マージしたコミットに`perfect-sync-v<version>`のタグを付けてプッシュします。Publish Perfect SyncワークフローがzipをGitHubリリースに添付します。VCCはhttps://animovi.toki317.dev/vpm.json からパッケージ一覧を読み込みます。

変更は必ず新しいバージョンとして出し、リリース済みのzipは置き換えません。VCCがキャッシュしている可能性があるためです。
