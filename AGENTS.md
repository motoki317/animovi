# Agent guide

- Write a failing test before you change behavior.
- Before you report a change as done, run `npm test`, `npm run typecheck`, and `npm run build`. If the change touches `src/app`, `src/components`, or `src/hooks`, also run `npm run test:e2e`.
- Before `npm run test:e2e`, stop every `next dev` that runs from this checkout. Playwright starts its own dev server on port 3000, and Next.js 16 refuses a second dev server in one directory. The refusal message names the PID to stop. If port 3000 serves another checkout, stop that server too, because Playwright reuses any server on port 3000.
- Never put camera footage in a PR, commit, issue, or comment: no videos and no frames from recorded clips, not even blurred or mosaiced. Show avatar renders and numbers instead.
- Before you check the app in a browser, read [docs/development/browser-testing.md](docs/development/browser-testing.md).
- Put the reason for a specific constant or workaround in a one- or two-line comment above that code. [docs/development/architecture.md](docs/development/architecture.md) holds only why the code is shaped the way it is.
- Keep dependencies current. When you start a change, run `npm outdated` and upgrade every package you can to its latest version. Put each major upgrade in its own commit, after you read its release notes. Keep the Docker base image on the newest Node.js LTS line, and `@types/node` on the same major. Record each version you hold back, and why, in [docs/development/architecture.md](docs/development/architecture.md).
- For changes under `unity/`, run `dotnet test unity/dev.toki317.animovi.perfect-sync/Tests~`. Without a local SDK, use `nix run nixpkgs#dotnet-sdk_10 -- test unity/dev.toki317.animovi.perfect-sync/Tests~`.

## Docs

- `docs/` is the source of the site at https://animovi-docs.toki317.dev (VitePress, `docs/.vitepress/config.mts`). README.md says what animovi does and links to the site.
- The sidebar runs in this order: Quickstart, Streaming, Settings, Avatars, Design, and Development. Siblings at each level are of one kind and named in the reader's words.
- One topic, one page. A parent page holds what its children share, and each child holds one variant, as in `docs/avatars/` (what animovi reads from a VRM, then Export from VRChat and Add Perfect Sync) and `docs/development/`.
- `docs/quickstart.md` holds the only quick start: open the app, import a VRM, and move, readable in a minute.
- `docs/streaming.md` leads with the installed app captured as a window, the path with the fewest pitfalls in any streaming software. An OBS browser source follows as the OBS-only alternative. Check each step on a real streaming setup before you change it.
- `docs/settings.md` follows the settings panel from top to bottom, one section per control with its range and default. When you add, rename, or move a control, update its section in the same change.
- Link to vendor docs for facts they own, such as OBS, Unity, and VRChat settings. Put contributor instructions in `docs/development/`, and history in commit messages.
- The design and architecture pages state only the why, about as long as noctiluca's [design page](https://github.com/motoki317/noctiluca/blob/main/docs/design.md). Code-level detail lives in code comments.
- Tracked files are public. Name test avatars by role (avatar A, a test VRM), and leave out personal names, avatar names, machine names, and home paths.
- Write only what a user needs to use the app, and show it with a screenshot, a diagram, or structure before text. Cut measurement setups, per-case tables, and test environment names. Memory and disk use stand alone, and a rough speed guide names only the CPU model.
- Take screenshots from the real app with a freely licensed avatar such as ニコニ立体ちゃん (Alicia Solid), and never commit the avatar file. Crop each screenshot to what its text explains, and save it as WebP under `docs/images/`.
- Capture the docs site in light mode and the app in its dark theme. Highlight controls with `outline: 3px solid #ff2e93; outline-offset: 2px` on the element. Keep its corner radius.
- Every docs page has a Japanese counterpart under `docs/ja/` with the same file name, updated in the same PR, and its Japanese text goes through gemini-rewrite.
- After a docs change, run `npm ci && npm run build` in `docs/`. The build fails on dead links. [Development](docs/development/index.md#docs) shows how to preview the site and serve the deployed image.
