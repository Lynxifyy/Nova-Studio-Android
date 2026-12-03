# Nova Studio v1.0.0

The first Android release of Nova Studio: a visual UI creation studio for Android, web and desktop
interfaces.

## Download

- `NovaStudio-v1.0.0.apk` — signed release APK for Android 8.0+ (API 26+).
- `NovaStudio-v1.0.0.apk.sha256` — checksum.

## What the APK does

The APK is the Android client for Nova Studio. On first launch, enter the address of a Nova Studio
server (for example `http://192.168.1.20:12001` when running `npm run dev` on your computer). The
app then opens the full studio: project dashboard, visual editor, device preview, interactive test
mode, code view, comments, sharing and live collaboration.

The APK does not bundle a server. Projects, accounts and collaboration are stored on the Nova server
you connect to, which keeps project data under your control. The server is included in this
repository (`apps/server`).

## Highlights

- Visual editor with drag, resize, multi-select, snapping, layers, groups and undo/redo.
- Deep inspector: layout, typography, borders, gradients, shadows, glow, blur, glassmorphism,
  states, animations and interactions.
- Device preview with phone/tablet presets, custom dimensions, DPI, DPR, orientation and the
  animated neon-blue canvas outline.
- Interactive test mode with working inputs, toggles, dialogs, navigation and component states.
- Code view for JSON, HTML, CSS, JavaScript, Jetpack Compose, Android XML, native Android,
  Material 3, Dear ImGui and SVG.
- Project dashboard with autosave, recovery, versions, favourites, search, import and export.
- Accounts, invitations, share links, five collaboration roles enforced by the server, comments,
  notifications and real-time WebSocket collaboration.
- ZIP export containing generated source, project files, design tokens, documentation and real
  Chromium-rendered PNG previews.

## Requirements

- Android 8.0 or newer.
- Network access to a running Nova Studio server.
- The server must be reachable from the phone. For local development, use your computer's LAN
  address rather than `localhost`, and allow port `12001` through the firewall.

## Install

1. Download the APK.
2. Allow installation from your browser or file manager when prompted.
3. Open Nova Studio, enter the server address and tap Connect.

## Verification

This release is built by `.github/workflows/build.yml` from the tagged commit. The workflow runs
`gradle :app:assembleRelease`, verifies the APK signature with `apksigner`, and publishes the APK
with a SHA-256 checksum. The repository's 73 unit/integration tests and 29 browser checks cover the
studio itself; the Android shell is verified by the Gradle build and signature check.

## Honest limitations

- The APK is a client, not an offline server. It needs a Nova Studio server.
- Generated Jetpack Compose/XML/ImGui source is not compiled or executed inside the app.
- Downloads generated as in-page blobs (for example ZIP exports) should be saved from a desktop
  browser; direct HTTP downloads are handled by Android's DownloadManager.
- Proton sign-in is not supported because Proton has no public third-party OAuth flow.

See `docs/architecture.md`, `docs/format-support.md` and `docs/incomplete.md` for details.
