# Development

[Architecture](architecture.md) explains why the code is shaped the way it is.

## Run animovi yourself

Install the dependencies and start Next.js from the repository root, then open `http://localhost:3000`.

```bash
npm install
npm run dev
```

The service worker registers only in a production build (`npm run build`, then `npm start`, or `docker build -t animovi . && docker run --rm -p 3000:3000 animovi`).

## Test

CI runs all of these:

```bash
npm test           # Vitest, foo.test.ts next to foo.ts
npm run typecheck
npm run build
npx playwright install chromium   # once
npm run test:e2e   # Playwright, stop `npm run dev` first
```

[AGENTS.md](https://github.com/motoki317/animovi/blob/main/AGENTS.md) says which of them your change needs. To test tracking with a video instead of your camera, see [Browser testing](browser-testing.md).

## Docs

Preview this [VitePress](https://vitepress.dev) site from `docs/`:

```bash
npm ci
npm run dev
npm run build   # fails on dead links
```

To serve the site as deployed, run this from the repository root and open `http://localhost:8080`:

```bash
docker run --rm -p 8080:80 $(docker build -q -f docs/Dockerfile .)
```

[AGENTS.md](https://github.com/motoki317/animovi/blob/main/AGENTS.md#docs) holds the rules for these pages. Each page also needs a Japanese version.

## Unity package

`unity/dev.toki317.animovi.perfect-sync` provides [Add Perfect Sync Expressions…](../avatars/perfect-sync.md). CI tests the code that matches blendshapes to expressions. To run the same tests without Unity:

```bash
dotnet test unity/dev.toki317.animovi.perfect-sync/Tests~
# Without the .NET SDK
nix run nixpkgs#dotnet-sdk_10 -- test unity/dev.toki317.animovi.perfect-sync/Tests~
```

To test it in Unity:

1. Install the package in a Unity 2022.3 avatar project that has NDMF VRM Exporter.
2. Add `dev.toki317.animovi.perfect-sync` to `testables` in `Packages/manifest.json`.
3. In the Test Runner, open the EditMode tab and run `Animovi.PerfectSync.Editor.Tests`.

### Release a version

1. Raise `version` in `unity/dev.toki317.animovi.perfect-sync/package.json`.
2. In `public/vpm.json`, add the same manifest under `packages["dev.toki317.animovi.perfect-sync"].versions[<version>]`. Set its `url` to `https://github.com/motoki317/animovi/releases/download/perfect-sync-v<version>/dev.toki317.animovi.perfect-sync-<version>.zip`.
3. Run `node scripts/check-vpm.mjs` to check both files, then merge the change. The merge also deploys `vpm.json`.
4. Tag the merged commit `perfect-sync-v<version>` and push the tag. The Publish Perfect Sync workflow attaches the zip to a GitHub release, and VCC reads the listing from https://animovi.toki317.dev/vpm.json.

Ship every change as a new version, and never replace a released zip, because VCC may have cached it.
