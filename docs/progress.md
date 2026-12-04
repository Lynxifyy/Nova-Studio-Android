# Development progress

Last verified: **2026-12-04** in the container described below.

## Environment actually used

- Node.js 24.22.3, npm 12.2.2, Python 3.13.15, Chromium (Playwright 1.65).
- JDK 21, Android SDK 35 / build-tools 35.0.0 and Gradle 8.9 were installed during this session to
  build the APK. **No Rust or C++ toolchain** is available.
- SQLite via `node:sqlite`; database at `data/nova.db`; exports at `data/exports`.

Everything below was executed here, not assumed.

## Phase status

| Phase | Status | Evidence |
| --- | --- | --- |
| 1. Foundation: build, shell, navigation, persistence, canonical model | Done | `npm run typecheck`, `npm run build`, 42 core + 8 web tests |
| 2. Visual editor: canvas, selection, drag, resize, hierarchy, inspector, undo/redo | Done | E2E checks “layer selection…”, “canvas drag…”, “undo…”, “redo…”, “appearance edit…” |
| 3. Device preview: presets, custom dimensions, density, orientation, neon outline | Done | E2E checks “preview renders an iframe…”, “neon blue outline”, “tablet dimensions”, “custom device width” |
| 4. Test mode: interactions, states, navigation, inputs, separation from editing | Done | E2E checks “test mode exposes the live document”, “test mode navigation switches screens” |
| 5. Formats: JSON, HTML/CSS/JS, Compose, Android XML, M3, native Android, ImGui, SVG | Done (with declared compatibility limits) | Adapter generation exercised for all 10; code view E2E checks Compose Kotlin and HTML regeneration |
| 6. Customisation: deep inspectors, effects, glassmorphism, tokens, reusable components | Done | E2E “inspector exposes glassmorphism controls”; glass presets and effects in `Inspector.tsx` / renderer |
| 7. Projects & accounts: dashboard, autosave, history, OAuth, cloud sync/collaboration | Done (OAuth requires provider credentials; Proton unsupported) | 27 server tests; E2E invite/accept/presence/live ops/role enforcement |
| 8. Polish & quality: workflows, bugs, performance, accessibility, builds, exports, recovery | Ongoing but release-ready for the definition of done | 29/29 E2E checks; full ZIP export verified |
| 9. Android APK and release automation | Done | Local `:app:testDebugUnitTest` (7 tests), `:app:lintDebug` clean, `:app:assembleDebug`; signed release APK verified with `apksigner` |
| 10. Native Android app (Compose, local-first) | Done for the native vertical slice | No WebView, no server prompt, SQLite projects, native canvas/inspector/device/test/code/export; see [android.md](android.md) |

## Native Android app

`apps/android` is a native Kotlin + Jetpack Compose app (package `studio.nova.app`, API 26+), not a
WebView shell. It opens into a local project dashboard, stores projects in on-device SQLite, and
includes the canvas, inspector, device preview, native test mode, generated code view and ZIP export.
There is no server setup screen. The release APK is built locally and by
`.github/workflows/build.yml`, signed with the Nova Studio release key, verified with `apksigner`,
and published as a GitHub release with a SHA-256 checksum.

```
certificate SHA-256 0F:4D:B8:EE:3D:3E:9C:B7:DE:6C:1B:4B:C6:9C:17:16:F6:2F:56:08:FF:42:24:9E:6A:D5:AC:47:8E:BC:08:61
native tests        10 passed (templates, registry, serialization, customisation fields, JSON/HTML/Compose generation)
android lint        clean (0 errors, 8 dependency/icon informational warnings)
release APK         11.4 MB, versionCode 4, versionName 1.3.0, Compose only
```

See [android.md](android.md) for the native architecture, build, cloud configuration and limits.

## Verification log

### Static checks

```
npm run typecheck   # core, server, web — clean
npm run build       # Vite production bundle — built
```

### Automated tests

```
@nova/core    42 passed
@nova/server  28 passed
@nova/web      8 passed
Total         78 passed
```

Core coverage includes: document normalization/corruption, layout (absolute/row/column/grid,
constraints), operation inverses, history, renderer output (glass, states, interactions), all format
adapters, validation, export warnings.

Server coverage includes: health, registration/login/duplicate/bad password, session auth, user
discovery/privacy, project CRUD/duplicate/sync, RBAC for every role, invitations and share links,
comments/notifications, version create/restore, asset upload + MIME rejection + hardening headers,
export ZIP contents and policy blocking, WebSocket auth/read-only enforcement, malformed-op rejection and live ops.

Web coverage includes: add/delete/duplicate/group/ungroup/reorder, frame/style edits, undo/redo,
autosave REST fallback, screen creation/activation.

### Browser E2E (Playwright, Chromium, production bundle served by the API)

29/29 checks passed, including:

- registration and dashboard load;
- project creation and starter canvas;
- JSON project import creating a real project;
- layer selection and canvas selection box;
- drag persisted to the server, undo restored the exact document, redo re-applied it;
- appearance edit persisted (`#ff2d55`);
- device preview iframe, neon outline, tablet resize, custom width;
- test-mode rendering and screen navigation;
- Compose Kotlin in the code view, format switch regenerating HTML;
- export dialog showing 29 files / 1,792 KB, real ZIP download;
- invitation → accept → collaborator opens project;
- presence and live operations reaching the collaborator without refresh;
- role downgrade, server 403 for viewer edits, read-only UI, persistence after reload.

### Export archive inspected

A completed export produced a 1,792 KB ZIP with 29 entries, including:

- `code/src/main/java/com/nova/<app>/ui/screens/DashboardScreen.kt`, `SettingsScreen.kt`,
  `MainActivity.kt`, `ui/theme/Color.kt`, `Type.kt`, `Theme.kt`;
- `project/ui_document.json`, `project.json`, `design_tokens.json`, `component_registry.json`,
  `project_metadata.json`;
- `preview/phone/*.png` (portrait + landscape), `preview/tablet/*.png` and
  `preview/preview_manifest.json` with real dimensions;
- `documentation/*.md`;
- `NOVA_EXPORT_MANIFEST.json` listing every file, format capabilities and warnings.

Preview PNGs were produced by Chromium from the shared renderer (not placeholders).

## Definition-of-done mapping

| Requirement | Where it works |
| --- | --- |
| Open app, create project | `/`, dashboard “New project”, `POST /api/projects` |
| Add, arrange, customise components | Canvas + layers + inspector + six component categories (Basic, Input, Navigation, Surfaces, Advanced, Layout) |
| Glassmorphism and advanced effects | Inspector glass section, shadows/gradients/glow/blend, shared renderer |
| Switch Design / Preview / Test | Toolbar mode switch, state preserved across modes |
| Phone/tablet/custom dimensions | Device controls, presets, DPR/DPI/orientation/safe area |
| Interact in test mode | Sandboxed runtime with navigation, inputs, dialogs, states |
| Access underlying code | Code mode with CodeMirror, 10 formats, split preview, limitations |
| Save and reopen | Autosave, SQLite persistence, recovery backups, versions |
| Export formats | Real ZIP with code, assets, project files, docs, previews, manifest |
| Collaborate | Accounts, discovery, invites, roles, WS presence/live ops, comments, notifications |
| Permissions enforced server-side | REST guard + WS checks, tested 403 for viewers |

## Android component customiser and visual refresh (v1.3.0)

- **New launcher icon**: layered 1024×1024 SVG source, adaptive background/foreground/monochrome
  layers, density-specific legacy PNGs and a circular round icon. The in-app header and dashboard use
  a dedicated 160 px brand mark.
- **Expanded component library**: Label, Chip, FAB, Segmented control, Stepper, Rating, Stat,
  Table, Timeline, Banner, Snackbar, Code block, Media, Upload, OTP and Map, each with defaults,
  descriptions and a “new” badge.
- **Double-tap customiser**: `CustomizeSheet.kt` provides Content, Style, Layout and Action tabs,
  live updates, image picking with persisted URI permission, glass preset, typography, effects,
  alignment/order, lock/hide and navigation/message/URL/toggle actions.
- **Test-mode actions**: tap actions now navigate, show a snackbar, open a URL or toggle state instead
  of a generic message.
- **Visual refresh**: app-mark editor header, segmented mode switcher, layer-count badge, dotted canvas
  grid, ambient radial glow, artboard label, floating zoom controls and a dashboard statistics row.
- **Export**: on-device pictures are copied into `assets/images/` and Android Canvas previews draw
  image nodes with cover/contain fit. Unsupported generated-code embedding is documented.
- **Showcase template** demonstrates the new components and customiser.
- **Verification**: 10 Android unit tests, `:app:lintDebug` (0 errors), signed `:app:assembleRelease`
  (11.4 MB, certificate SHA-256 `0F:4D:B8:EE…`), 78 TypeScript tests still passing.
  Published as the `v1.3.0` release.

## v1.3.0 published (2026-12-04)

- `main` commit `30fb162` ("Release Nova Studio 1.3.0") and annotated tag `v1.3.0` pushed.
- GitHub release: https://github.com/Lynxifyy/Nova-Studio-Android/releases/tag/v1.3.0
  - `NovaStudio-v1.3.0.apk` 11,362,200 bytes, SHA-256
    `e8aa537e619f997b788ba0830fa134cfeb4c054ac80ae403512e2f152f212539`.
  - `NovaStudio-v1.3.0.apk.sha256` attached.
  - Signed by the existing Nova Studio key; package `studio.nova.app`, versionCode 4, versionName 1.3.0.
- CI: tag run `47396626024` succeeded and published the release.

## 1.2.0 polish

- **Android renderer**: corrected modifier order (alpha → blur → shadow → clip → background →
  glass), added the animated neon-blue device outline, fixed pointer-gesture ordering so drag/resize
  and test-mode input do not fight, and surfaced editor action feedback through a snackbar.
- **Android export**: every screen now gets `preview/phone/` and `preview/tablet/` PNGs (gradient
  backgrounds and fills are rendered, not flattened to black), plus `project/ui_document.json`,
  tokens, component registry, metadata, documentation and a manifest with per-file sizes. The
  dialog exposes include-previews/assets/documentation switches.
- **Android platform**: system bar icon appearance follows the light/dark theme; lint errors fixed
  (`windowLightNavigationBar` on API 26 and an unused `BoxWithConstraints` scope).
- **Server security**: OAuth state is now bound to an HttpOnly SameSite cookie and expires after
  10 minutes; rate-limiter buckets are bounded; WebSocket/REST op validation walks node trees to
  reject malformed children; comment `@username` mentions create real notifications.
- **Web**: dashboard ambient background, mention hints in comments, live notification toasts in the
  editor, and notification refresh on window focus/every 30 seconds. Product version 1.2.0.
- **Web performance**: lazy page routes plus vendor chunk splitting; replacing the wildcard Lucide
  import with an explicit icon map cut the icon chunk from 570 KB to 18 KB. The initial bundle is
  split into cacheable React/vendor/core/validation chunks with no chunk-size warning.
- **Dependencies**: vitest upgraded to 5.1.2 across all workspaces; `npm audit` reports 0
  vulnerabilities and `npm ci --dry-run` accepts the lockfile.
- **Verification**: 78 TypeScript tests, 7 Android unit tests, Android lint (0 errors, 6
  informational/dependency warnings), 29/29 E2E checks, `:app:assembleRelease` signed with the
  Nova Studio release key.

## Bugs found and fixed during verification

- Text nodes clipped overflowing copy in generated HTML; registry now opts text/badge/tooltip out of
  clipping, and `normalizeDocument` migrates older documents.
- Duplicating a selection left the original selected; the store now selects the new copies.
- Export screenshots targeted the wrong selector; corrected to the per-screen stage element.
- Presence showed the current user as a remote collaborator; self is now filtered from avatars,
  remote selection boxes and cursors.
- Vite HMR was hard-wired to `wss:443`; it is now opt-in with `NOVA_PUBLIC_HMR=1` so local E2E runs
  without websocket noise.
- Share joins were not rate-limited; added a limiter.
- Uploaded SVG could script the studio origin; assets now require image/font MIME, are size-capped,
  and are served with `nosniff` + sandbox CSP.
- E2E `addInitScript` wrote `localStorage` into sandboxed preview frames; guarded in the harness.

## Remaining work

See [incomplete.md](incomplete.md) for the honest list of what is not implemented or not verifiable
in this environment (native Android execution, full text CRDT, Proton OAuth, email delivery,
horizontal scaling, etc.).
