# Development

## Run animovi yourself

animovi is a Next.js app. To run it from source:

```bash
npm install
npm run dev
```

Then open http://localhost:3000. The service worker that lets the page load offline registers only in a production build (`npm run build`, then `npm start`).

To run the production build in Docker:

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

Write a failing test before you change behavior. Unit tests sit next to their source (`foo.ts` and `foo.test.ts`). End-to-end tests are in `tests/e2e/`. [AGENTS.md](../AGENTS.md) lists the checks to run before you report a change as done.

To check the app in a browser without a camera, see [Browser testing](browser-testing.md). [Architecture](architecture.md) records the library choices, the left-right convention, and performance measurements.

## Unity package

The Unity package `unity/dev.toki317.animovi.perfect-sync` adds the **Add Perfect Sync Expressions…** menu item that [Perfect Sync avatars](perfect-sync.md) describes.

Run `dotnet test unity/dev.toki317.animovi.perfect-sync/Tests~` with the .NET 10 SDK, or `nix run nixpkgs#dotnet-sdk_10 -- test unity/dev.toki317.animovi.perfect-sync/Tests~` with Nix. These tests compile the same matching code as Unity without starting the editor. The Perfect Sync checks workflow runs these tests and the listing checks on pushes and pull requests that change `unity/**`, `public/vpm.json`, `scripts/check-vpm*.mjs`, or `.github/workflows/perfect-sync*.yml`.

To test the package in Unity, install it in a Unity 2022.3 avatar project that has NDMF VRM Exporter. Add `dev.toki317.animovi.perfect-sync` to `testables` in `Packages/manifest.json`, then run `Animovi.PerfectSync.Editor.Tests` in the EditMode tab of the Test Runner.

To release a version:

1. Raise `version` in `unity/dev.toki317.animovi.perfect-sync/package.json`. Add the same manifest under `packages["dev.toki317.animovi.perfect-sync"].versions[<version>]` in `public/vpm.json` with `url` set to `https://github.com/motoki317/animovi/releases/download/perfect-sync-v<version>/dev.toki317.animovi.perfect-sync-<version>.zip`. Run `node scripts/check-vpm.mjs` to verify that `public/vpm.json` matches `package.json` and has valid release zip URLs.
2. Merge the change, then tag the merged commit `perfect-sync-v<version>` and push the tag. The Publish Perfect Sync workflow packages the directory without `Tests~` and attaches `dev.toki317.animovi.perfect-sync-<version>.zip` to a GitHub release named `perfect-sync-v<version>`. VCC reads the listing from https://animovi.ns.toki317.dev/vpm.json.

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
TrackingFrameBuffer ◄──── postMessage ────────────┘
   │ latest TrackingFrame
   ▼
AvatarScene render loop (Three.js + three-vrm), on every drawn frame:
   AvatarDriver: smoothing, bone rotations, and expressions
   vrm.update(), then render
```

If the worker does not start within 15 seconds, or fails later, the same pipeline runs on the main thread. Settings persist in `localStorage`, and imported VRMs persist in IndexedDB.
