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
