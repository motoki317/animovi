# Development

This section is for contributors. It covers how to run and test animovi, and [Architecture](architecture.md) records the decisions and measurements behind the code.

## Run animovi yourself

Install the dependencies and start Next.js from the repository root.

```bash
npm install
npm run dev
```

Then open `http://localhost:3000`. The service worker registers only in production (`npm run build`, then `npm start`).

Build and run the production image with Docker.

```bash
docker build -t animovi .
docker run --rm -p 3000:3000 animovi
```

## Commands

```bash
npm run dev          # Dev server
npm test             # Unit tests (Vitest)
npm run test:watch   # Unit tests in watch mode
npm run typecheck    # Type-check everything, including tests (next build skips test files)
npm run test:e2e     # End-to-end tests (Playwright) against a dev server on port 3000
npm run build        # Production build
npm start            # Serve the production build
```

Unit tests sit next to their source (`foo.ts` and `foo.test.ts`). Playwright tests are in [tests/e2e/](https://github.com/motoki317/animovi/tree/main/tests/e2e). Follow the test requirements in [AGENTS.md](https://github.com/motoki317/animovi/blob/main/AGENTS.md).

For footage playback and diagnostic overlays, see [Browser testing](browser-testing.md).

## Docs

This site builds from `docs/` with [VitePress](https://vitepress.dev). Preview it while you edit:

```bash
cd docs
npm ci
npm run dev
```

`npm run build` fails on dead links. `docs/Dockerfile` builds the deployed site from the repository root, and `docker run --rm -p 8080:80 $(docker build -q -f docs/Dockerfile .)` serves it at `http://localhost:8080`.

## Unity package

The Unity package `unity/dev.toki317.animovi.perfect-sync` provides **Add Perfect Sync Expressions…**. See [Add Perfect Sync](../avatars/perfect-sync.md).

Run `dotnet test unity/dev.toki317.animovi.perfect-sync/Tests~` with the .NET 10 SDK, or `nix run nixpkgs#dotnet-sdk_10 -- test unity/dev.toki317.animovi.perfect-sync/Tests~` with Nix. The tests compile Unity's matching code without starting the editor. The workflow runs these tests and the listing checks when the package, VPM listing, `scripts/check-vpm*.mjs`, or Perfect Sync workflows change. See [Perfect Sync checks](https://github.com/motoki317/animovi/blob/main/.github/workflows/perfect-sync.yml).

To test the package in Unity, install it in a Unity 2022.3 avatar project that has NDMF VRM Exporter. Add `dev.toki317.animovi.perfect-sync` to `testables` in `Packages/manifest.json`, then run `Animovi.PerfectSync.Editor.Tests` in the EditMode tab of the Test Runner.

### Release a version

1. Raise `version` in `unity/dev.toki317.animovi.perfect-sync/package.json`. Add the same manifest under `packages["dev.toki317.animovi.perfect-sync"].versions[<version>]` in `public/vpm.json` with `url` set to `https://github.com/motoki317/animovi/releases/download/perfect-sync-v<version>/dev.toki317.animovi.perfect-sync-<version>.zip`. Run `node scripts/check-vpm.mjs` to verify that `public/vpm.json` matches `package.json` and has valid release zip URLs.
2. Merge the change, then tag the merged commit `perfect-sync-v<version>` and push the tag. The Publish Perfect Sync workflow packages the directory without `Tests~` and attaches `dev.toki317.animovi.perfect-sync-<version>.zip` to a GitHub release named `perfect-sync-v<version>`. VCC reads the listing from https://animovi.toki317.dev/vpm.json.

Never replace a released zip. Ship every change as a new version, because VCC may keep a cached copy of a version it has already downloaded.

## How it works

```
Main thread                                    Web Worker
───────────                                    ──────────
<video> (camera)
   │ createImageBitmap()
   └──────────── postMessage ─────────────────► MediaPipe Holistic Landmarker
                                                (Face Landmarker if Pose and Hand Tracking are off)
                                                   │ landmarks and face blendshapes
                                                   ▼
                                                estimators and solvers:
                                                camera-space targets (TrackingFrame)
Engine.observe      ◄──── postMessage ────────────┘
   │ latest tracking targets
   ▼
AvatarScene render loop (Three.js + three-vrm), on every drawn frame:
   Engine.draw: camera follow, smoothing, bone rotations, and expressions
   vrm.update(), then render
```

The controller can run the same detection pipeline on the main thread. See [Detection pipeline](architecture.md#detection-pipeline).

Settings persist in `localStorage`. Imported VRMs persist in IndexedDB. See [Architecture](architecture.md) for design decisions and measurements.
