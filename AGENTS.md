# Agent guide

- Write a failing test before you change behavior.
- Before you report a change as done, run `npm test`, `npm run typecheck`, and `npm run build`. If the change touches `src/app`, `src/components`, or `src/hooks`, also run `npm run test:e2e`.
- Before `npm run test:e2e`, stop every `next dev` that runs from this checkout. Playwright starts its own dev server on port 3000, and Next.js 16 refuses a second dev server in one directory. The refusal message names the PID to stop. If port 3000 serves another checkout, stop that server too, because Playwright reuses any server on port 3000.
- Before you check the app in a browser, read [docs/browser-testing.md](docs/browser-testing.md).
- Put decisions and measurements that the code cannot show in [docs/architecture.md](docs/architecture.md).
- Keep dependencies current. When you start a change, run `npm outdated` and upgrade every package you can to its latest version. Put each major upgrade in its own commit, after you read its release notes. Keep the Docker base image on the newest Node.js LTS line, and `@types/node` on the same major. Record each version you hold back, and why, in [docs/architecture.md](docs/architecture.md).
- For changes under `unity/`, run `dotnet test unity/dev.toki317.animovi.perfect-sync/Tests~`. Without a local SDK, use `nix run nixpkgs#dotnet-sdk_10 -- test unity/dev.toki317.animovi.perfect-sync/Tests~`.
