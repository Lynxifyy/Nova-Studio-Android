# Native Android app

`apps/android` is a native Kotlin + Jetpack Compose application (package `studio.nova.app`, API 26+).
It is **not** a WebView wrapper. The app opens directly into a local project dashboard and never asks
for a server address.

## What the native app does

- **Dashboard** — create projects from Blank, Starter, Showcase, Login or Dashboard templates; search,
  filter, favourite, archive, rename, duplicate, delete and import a Nova JSON project.
- **Native canvas** — drag, resize, 8 px grid snapping, centre guides, multi-select (long-press or the
  Layers multi-select switch), layers reordering, lock/hide, undo/redo, 350 ms autosave, a dotted
  workspace grid and floating zoom controls. Double-tap any layer to open the full customiser.
- **Material 3 inspector** — position, size, fill, gradient, stroke, radius, opacity, blur,
  glassmorphism, outer shadow, neon glow, typography, alignment, component states, options, icons and
  navigation targets.
- **Component customiser** — a four-tab bottom sheet for content, style, layout and actions. It supports
  text, raster image picking (persisted URI permission), image fit, icon selection, option lists,
  checked/value state, disabled/loading states, rotation, padding, letter spacing, all colours,
  typography, effects, a one-tap glass preset, alignment/order/lock/hide and tap actions
  (navigate, message, URL or notify).
- **Device preview** — compact/standard/large phones, small/standard/large tablets, custom
  width/height/DPI, portrait/landscape and zoom. The animated neon-blue frame surrounds the active
  canvas.
- **Test mode** — native Compose buttons, switches, checkboxes, radio buttons, sliders, text fields,
  dropdowns, segmented controls, steppers, ratings, chips and screen navigation. Tap actions run
  (navigate, snackbar message, external URL, notify), editing handles disappear and the document is
  not mutated by test interactions.
- **Code view** — generated JSON, standalone HTML/CSS and Jetpack Compose source, with copy and
  export.
- **ZIP export** — a real archive containing:
  - `project/project.json`, `project/ui_document.json`, `design_tokens.json`,
    `component_registry.json` and `project_metadata.json`
  - `code/screen.html` and `code/HomeScreen.kt`
  - `documentation/README.md`, `project_overview.md`, `component_reference.md`,
    `export_information.md`
  - `preview/phone/screen_NN_*.png` and `preview/tablet/screen_NN_*.png` for every screen,
    rendered from the document with Android Canvas, plus `preview/preview_manifest.json`
  - `NOVA_EXPORT_MANIFEST.json` with per-file sizes
  - `assets/images/` for every picture picked on-device, plus `assets/README.txt`
  Preview, asset and documentation inclusion can be turned off in the export dialog.

  The archive is written to the app cache and shared through the Android share sheet using a
  `FileProvider`.

## Local-first storage

Projects are stored in an on-device SQLite database (`data/ProjectStore.kt`). Every edit updates the
in-memory `NovaProject`, schedules an autosave and refreshes the dashboard metadata. There is no
server dependency, no login wall and no first-run network prompt.

## Nova Cloud configuration

The app has an optional build-time cloud endpoint:

```properties
# apps/android/gradle.properties
novaCloudUrl=https://your-nova-cloud.example
```

It is exposed as `BuildConfig.NOVA_CLOUD_URL` and shown in Settings. When it is blank, the app reports
**local-first mode** and works fully offline. This build does **not** implement account sign-in,
project upload or cloud sync; the property is a configuration seam for a future client. The
repository's `apps/server` is the reference Nova Cloud backend, but deploying it is an infrastructure
step that requires a host, database and OAuth credentials. This build does not ship a public managed
endpoint, and Settings says so rather than pretending to sync.

## Architecture

```
apps/android/app/src/main/java/studio/nova/app/
├── MainActivity.kt          Compose entry point
├── ui/NovaApp.kt            dashboard/editor routing
├── ui/DashboardScreen.kt    project dashboard, create/import/settings
├── ui/Theme.kt              Material 3 dark/light schemes
├── model/Model.kt           canonical NovaProject/NovaScreen/NovaNode
├── model/Catalog.kt         component registry and defaults
├── model/Templates.kt       templates and device presets
├── data/ProjectStore.kt     SQLite persistence, import, duplicate
├── editor/EditorViewModel.kt  editing, undo/redo, autosave, selection, devices
├── editor/EditorScreen.kt   top bar, mode chips, bottom navigation
├── editor/CanvasView.kt     scaled device frame, drag/resize, neon outline
├── editor/NodeView.kt       native component renderer and test interactions
├── editor/Panels.kt         components, layers, device and inspector sheets
├── editor/CustomizeSheet.kt content/style/layout/action component customiser
├── editor/CodeSheet.kt      generated code view
├── export/CodeGenerator.kt  JSON, HTML and Compose generation
├── export/Exporter.kt       ZIP + PNG preview rendering + share
└── ui/ExportDialog.kt       export UI
```

## Build and test

```bash
cd apps/android
JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64 \
ANDROID_HOME=/workspace/tools/android-sdk \
/workspace/tools/gradle-8.9/bin/gradle :app:testDebugUnitTest :app:assembleRelease
```

The release build is signed with the `NOVA_KEYSTORE` environment variables when present; otherwise it
falls back to the debug key. CI supplies the release key from repository secrets and verifies the
signature with `apksigner`.

## CI and releases

`.github/workflows/build.yml`:

- builds on pushes to `main` that touch `apps/android/**` or the workflow;
- builds on tags matching `v*` and publishes a GitHub release;
- supports manual `workflow_dispatch` with an optional `release` flag;
- runs `:app:testDebugUnitTest` and `:app:assembleRelease`;
- uploads `NovaStudio-v<version>.apk` and `.sha256`;
- publishes the release for tags.

Version and version code live in `apps/android/gradle.properties` (`novaVersion`, `novaVersionCode`).

## Current limitations

- The native client does **not** yet include accounts, invitations, comments or real-time
  collaboration. Those remain in the web studio and server. The native document and store are
  structured so a sync client can be added without changing the editor model.
- No public managed Nova Cloud endpoint is deployed by this repository. `novaCloudUrl` is the seam
  for one; deploying it needs infrastructure credentials that are not present here.
- Generated Compose/HTML is source, not compiled inside the app.
- No emulator or physical device is available in this environment. The APK is verified by a successful
  Compose compile, native Kotlin unit tests, release packaging and signature checks, not by an
  on-device UI run.
