# Desktop updater and release management (M48)

## Scope

- Main-process updater service using `electron-updater` (generic provider)
- Narrow preload/IPC surface for check / download / install / status
- Settings UI for update state
- NSIS installer packaging + `latest.yml` validation scripts
- Fail-closed production behavior until trusted HTTPS feed + signing readiness

## What is deliberately deferred (M62)

- Authenticode certificate acquisition and final Windows signing setup
- Real production update hosting / DNS / TLS cutover
- Publishing signed installers to a live feed

Until those exist, keep `DESKTOP_UPDATES_ENABLED=false` (default). Packaged installs also require `DESKTOP_CODE_SIGNING_CONFIGURED=true` before `quitAndInstall` is allowed.

## Local validation without a live feed

1. Unit tests cover config, release-note sanitization, and updater lifecycle via a mock engine.
2. `pnpm desktop:package` remains the unsigned unpacked smoke path.
3. `pnpm desktop:package:installer` generates NSIS + `latest.yml` when you need metadata validation.
4. Optional mock in unpackaged dev:

```powershell
$env:DESKTOP_UPDATES_ENABLED="true"
$env:DESKTOP_UPDATE_ALLOW_MOCK="true"
$env:DESKTOP_UPDATE_FEED_URL="http://localhost:9/mock-feed"
$env:DESKTOP_UPDATE_MOCK_VERSION="0.0.1"
$env:DESKTOP_CODE_SIGNING_CONFIGURED="true"
pnpm --filter @project/desktop dev
```

Mock mode never contacts a network feed.

## Security notes

- Renderer cannot supply feed URLs, channels, or executable paths.
- Release notes are stripped to plain text.
- Update failures do not block login, transcription, or assistance.
- Building artifacts ≠ publishing a release.
