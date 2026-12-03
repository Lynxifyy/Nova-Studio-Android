# Android APK

`apps/android` is the Android client for Nova Studio. It is a small, dependency-free WebView shell
(Java, platform APIs only) that connects to a Nova Studio server.

## Why a client instead of a bundled server

Nova Studio's projects, accounts, collaboration, comments and exports live in `apps/server`
(Node.js + SQLite). Android cannot run that server inside a normal APK, and bundling a second
implementation would fork the canonical document and permission model. The APK therefore connects
to the same server as the web app, so both clients see the same projects and the same server-side
permissions.

## Features

- First-run server setup with URL validation and a persisted address.
- Full-screen WebView with JavaScript, DOM storage, cookies and mixed-content compatibility for LAN
  development servers.
- File picker support for asset uploads and project import.
- Android DownloadManager for HTTP downloads.
- Menu with Reload, Server settings and Open in browser.
- Connection error dialog with Retry, Server settings and Open in browser.
- Back navigation follows WebView history.
- Dark Material theme and adaptive launcher icon.

## Build

```bash
cd apps/android
ANDROID_HOME=/path/to/android-sdk gradle :app:assembleRelease
```

The release build is signed with the repository's `NOVA_KEYSTORE` secrets when present, otherwise
it falls back to the debug key. CI uses the release key and verifies the signature.

Version and version code live in `apps/android/gradle.properties` (`novaVersion`,
`novaVersionCode`).

## CI and releases

`.github/workflows/build.yml`:

- builds on pushes to `main` that touch `apps/android/**` or the workflow;
- builds on tags matching `v*` and publishes a GitHub release;
- supports manual `workflow_dispatch` with an optional `release` flag;
- uploads `NovaStudio-v<version>.apk` and its `.sha256` as artifacts.

To publish a release, update the version in `gradle.properties`, commit, then push a matching tag:

```bash
git tag v1.0.0
git push origin v1.0.0
```

The workflow requires these repository secrets for release signing:

- `NOVA_KEYSTORE_BASE64`
- `NOVA_STORE_PASSWORD`
- `NOVA_KEY_ALIAS`
- `NOVA_KEY_PASSWORD`

The keystore and passwords are not committed. If the secrets are absent the workflow still builds an
installable debug-signed APK and prints a warning.

## Limitations

- A server must be reachable from the phone; `localhost` on the phone is not your computer.
- In-page blob downloads (ZIP exports generated in JavaScript) are not saved by WebView. Use a
  desktop browser for those, or wire a JavaScript bridge in a future release.
- The Android shell does not compile generated Kotlin/XML/ImGui projects; those are exported source.
