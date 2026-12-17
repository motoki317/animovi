# Development

This section is for contributors. It covers how to run and test animovi, and [Architecture](architecture.md) explains why the code is shaped the way it is.

## Run animovi yourself

Install the dependencies and start Next.js from the repository root, then open `http://localhost:3000`.

```bash
npm install
npm run dev
```

The service worker registers only in a production build (`npm run build`, then `npm start`, or `docker build -t animovi . && docker run --rm -p 3000:3000 animovi`).

## Test

CI runs `npm test` (Vitest), `npm run typecheck`, and `npm run build`. `npm run test:e2e` runs the Playwright tests in [tests/e2e/](https://github.com/motoki317/animovi/tree/main/tests/e2e) against a dev server on port 3000. Unit tests sit next to their source (`foo.ts` and `foo.test.ts`). Follow the test requirements in [AGENTS.md](https://github.com/motoki317/animovi/blob/main/AGENTS.md), and see [Browser testing](browser-testing.md) for footage playback and the debug view.

## Docs

This site builds from `docs/` with [VitePress](https://vitepress.dev). Preview it with `npm ci && npm run dev` in `docs/`. `npm run build` in `docs/` fails on dead links, and `docker run --rm -p 8080:80 $(docker build -q -f docs/Dockerfile .)` from the repository root serves the deployed site at `http://localhost:8080`. [AGENTS.md](https://github.com/motoki317/animovi/blob/main/AGENTS.md#docs) holds the rules for these pages, including the Japanese counterpart that each page needs.

## Unity package

The Unity package `unity/dev.toki317.animovi.perfect-sync` provides **Add Perfect Sync Expressions…** ([Add Perfect Sync](../avatars/perfect-sync.md)). Its tests compile the matching code without the Unity editor: run `dotnet test unity/dev.toki317.animovi.perfect-sync/Tests~` with the .NET 10 SDK, or `nix run nixpkgs#dotnet-sdk_10 -- test unity/dev.toki317.animovi.perfect-sync/Tests~`. [Perfect Sync checks](https://github.com/motoki317/animovi/blob/main/.github/workflows/perfect-sync.yml) runs them in CI.

To test the package in Unity, install it in a Unity 2022.3 avatar project that has NDMF VRM Exporter. Add `dev.toki317.animovi.perfect-sync` to `testables` in `Packages/manifest.json`, then run `Animovi.PerfectSync.Editor.Tests` in the EditMode tab of the Test Runner.

### Release a version

1. Raise `version` in `unity/dev.toki317.animovi.perfect-sync/package.json`. Add the same manifest under `packages["dev.toki317.animovi.perfect-sync"].versions[<version>]` in `public/vpm.json` with `url` set to `https://github.com/motoki317/animovi/releases/download/perfect-sync-v<version>/dev.toki317.animovi.perfect-sync-<version>.zip`. Run `node scripts/check-vpm.mjs` to verify that `public/vpm.json` matches `package.json` and has valid release zip URLs.
2. Merge the change, then tag the merged commit `perfect-sync-v<version>` and push the tag. The Publish Perfect Sync workflow attaches the package zip to a GitHub release, and VCC reads the listing from https://animovi.toki317.dev/vpm.json.

Never replace a released zip. VCC may keep a cached copy of a version it has already downloaded, so ship every change as a new version.
