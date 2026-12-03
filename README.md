# Nova Studio

**Nova Studio** is a no-code visual UI studio for Android and the web. Design a screen on a
device-accurate canvas, customise every property down to the last shadow, preview it on phones and
tablets, click through it in a live test runtime, read or edit the generated code, collaborate with
other people in real time, and export a real project archive with source, assets, previews and
documentation.

It runs as a local-first web application: a React + Material-3-inspired studio, a strongly typed
document core, and a Node/Express + SQLite collaboration server. The original brief asked for the
core in Rust; this environment has no Rust toolchain, so the core is pure TypeScript with a
Rust-portable design (see [docs/incomplete.md](docs/incomplete.md)).

> **This repository targets a no-Android-SDK environment.** Nova Studio *generates* Jetpack
> Compose, Android XML, Material 3 themes and Gradle files, but it never compiles or runs an
> Android build here. See [The no-Android-SDK boundary](#the-no-android-sdk-boundary).

---

## What works today

### Studio shell
- Project dashboard with search, sort, filters (all / favourites / shared / recent / archived),
  create, duplicate, rename, archive, delete, favourite, thumbnails and recent-edit metadata.
- Three editor modes plus a code mode: **Design**, **Preview**, **Test**, **Code**.
- Dark-first Material 3 interface with a light theme, consistent tokens, and a neon-blue device
  outline that animates when the canvas becomes editable.
- Keyboard shortcuts, a command palette (`Ctrl/Cmd+K`), notifications, account settings and
  share/export dialogs.

### Visual editor
- Drag, resize (8 handles), marquee select, shift multi-select, duplicate, delete, copy/paste,
  group/ungroup, reorder, lock/hide, rename, nested containers and screens.
- Snapping to sibling and parent edges/centres with alignment guides.
- Undo/redo with an inverse-operation history, autosave, crash recovery backups, server snapshots.
- Layers panel synchronised with canvas selection; component library with search and categories;
  screens, assets, templates, design tokens and reusable components panels.
- A context-sensitive inspector for layout, size, constraints, spacing, fill, gradients, borders,
  corner radii (uniform or per-corner), opacity, blur, shadows (multiple, inner/outer), glow,
  blend modes, clipping, typography, component states, animation, interactions and advanced props.
- A dedicated **glassmorphism** section with presets (Frosted, Ultra Thin, Deep Smoke, Neon Rim,
  Specular Card), tint, blur, transparency, border opacity, specular highlight and noise.

### Device preview
- Phone, tablet and custom device classes; compact/standard/large presets, Pixel 8 Pro, custom
  width/height, DPI, pixel ratio, orientation, safe areas and display scale.
- The preview is an iframe of the **same shared renderer** used by the canvas, not a stretched
  screenshot. Responsive breakpoints are applied from the document.

### Test mode
- A sandboxed interactive runtime: clicks, toggles, checkboxes, radios, sliders, dropdowns, text
  input, dialogs, navigation between screens, scrolling, animations, hover/pressed/focus/disabled
  states, and restart/back-to-editing controls.
- The runtime is explicitly labelled as an HTML/CSS simulation of the document. Native
  Compose/Android behaviour is approximated and never claimed to be executed.

### Code and formats
Ten format adapters share one canonical document model:

| Format | Code view | Import | Export | Preview |
| --- | --- | --- | --- | --- |
| JSON UI document | yes | yes | yes | native (shared renderer) |
| HTML / CSS / JavaScript | yes | HTML | yes | native (shared renderer) |
| CSS design system | yes | no | yes | compatibility |
| JavaScript runtime | yes | no | yes | compatibility |
| Jetpack Compose | yes | no | yes (Kotlin + Gradle + theme) | compatibility |
| Android XML | yes | no | yes (layouts, drawables, values) | compatibility |
| Material Design 3 | yes | no | yes (theme + tokens) | compatibility |
| Native Android structures | yes | no | yes (manifest, theme, activity) | compatibility |
| Dear ImGui | yes | no | yes (C++ header/source) | compatibility |
| SVG | yes | no | yes | compatibility |

Every adapter declares `renderer: 'native' | 'compatibility'`, its import support and its
limitations. The code panel shows those limitations, supports split preview, copy/download and
per-file tabs. JSON is lossless and HTML is a best-effort conversion; both can be imported from
the dashboard (**Import**).
with warnings. Nothing is silently discarded.

### Projects, accounts and collaboration
- Email/password accounts (scrypt hashes, HMAC-signed session tokens) and Google/Discord OAuth
  when provider credentials are configured. Proton is reported as unsupported rather than faked.
- User discovery (username, display name, email where discoverable), invitations, accept/decline,
  share links with roles, collaborator removal and role changes.
- Roles enforced **server-side** on every request and WebSocket message: owner, admin, editor,
  commenter, viewer. Owners control project policy (export allowed, comments allowed, etc.).
- Real-time collaboration over WebSockets: live operations, presence, remote selections, editing
  indicators, cursors, notifications, comments and mentions.
- Concurrent edits use a Lamport-clock operation log with per-site ordering and deterministic
  last-writer-wins per property. Structural operations (add/delete/move) are rebased against the
  current document, so edits to different nodes do not overwrite each other.
- Offline edits queue locally and synchronise through the REST fallback when the socket is down;
  a local backup is written on every change and offered for recovery after a crash.

### Export
The **Export** button produces a real ZIP (built with `fflate` on the server) containing:

```
NOVA_<project>/
  code/            generated source, assets, configuration, README
  preview/         real PNG screenshots per screen and device + preview_manifest.json
  project/         project.json, ui_document.json, design_tokens.json, registry, metadata
  documentation/   overview, component reference, export information, dependencies
  NOVA_EXPORT_MANIFEST.json
```

Previews are rendered by Chromium/Playwright from the shared renderer at the requested device
sizes and pixel ratios. If Chromium is unavailable the export **reports that previews could not be
generated** and writes no placeholder PNGs. Export progress, errors, archive contents and a
download button are shown in the dialog.

---

## Android APK

`apps/android` is a dependency-free Android client (API 26+) that connects to a Nova Studio server.
On first launch it asks for the server address, then opens the full studio. Build it locally with:

```bash
cd apps/android
ANDROID_HOME=/path/to/android-sdk gradle :app:assembleRelease
```

`.github/workflows/build.yml` builds and signs the APK on CI, uploads it as an artifact, and
publishes a GitHub release for tags matching `v*`. See [docs/android.md](docs/android.md). Download the signed APK from [release v1.0.0](https://github.com/Lynxifyy/Nova-Studio-Android/releases/tag/v1.0.0).

## Quick start

Requirements: **Node.js >= 22.5** (tested on 24.22.3) and npm. No JDK, Android SDK, Rust toolchain
or C++ compiler is required for the web application.

```bash
npm install
npm run dev          # API on :12001, Vite on :12000
```

Open <http://localhost:12000>, create an account and a starter project.

Production-style run (the API serves the built SPA):

```bash
npm run build
npm start            # http://localhost:12001
```

### Optional OAuth

Google and Discord are enabled only when credentials exist. Without them the buttons explain that
the provider is not configured — they never simulate a login.

```bash
GOOGLE_CLIENT_ID=...      GOOGLE_CLIENT_SECRET=...
DISCORD_CLIENT_ID=...     DISCORD_CLIENT_SECRET=...
PUBLIC_URL=http://localhost:12001
```

Register these redirect URIs with the providers:

- `PUBLIC_URL/api/auth/oauth/google/callback`
- `PUBLIC_URL/api/auth/oauth/discord/callback`

Proton does not expose a general-purpose OAuth/OIDC API for third-party apps. Nova Studio therefore
lists Proton as *unsupported* in `GET /api/auth/providers` and does not pretend otherwise.

### Hosted dev preview

Vite's HMR client needs the public hostname. When serving behind an HTTPS proxy:

```bash
NOVA_PUBLIC_HMR=1 npm run dev:web
```

---

## The no-Android-SDK boundary

This container has no JDK, Android SDK, Gradle, Rust or C++ toolchain. Nova Studio is built around
that constraint instead of hiding it:

1. **Generation, not compilation.** Compose/XML/Material 3/Gradle output is source code produced by
   pure TypeScript adapters. There is no `gradlew`, `aapt2`, `d8` or emulator invocation anywhere in
   the product.
2. **One renderer, honestly labelled.** The canvas, device preview, test mode and export previews
   all use the shared HTML/CSS renderer in `packages/core/src/render`. This is the *actual* layout
   engine for the canonical document, so device resizing and interactions are real. For Compose,
   XML, ImGui and SVG exports the renderer is a **compatibility preview** of the document, not a
   native execution of the generated code. The UI and adapter metadata say so.
3. **No fake native results.** There is no "Run on Android" button that secretly renders HTML.
   The test mode banner states that it is an interactive HTML/CSS simulation.
4. **Exports are inspectable.** Kotlin, XML, Gradle, C++ and SVG files are real text you can open in
   Android Studio or a C++ project. Whether they compile in a full Android toolchain is a separate
   verification step that this environment cannot perform; the export documentation lists the
   assumptions and limitations per format.

The boundary keeps the product testable here (73 unit/integration tests plus a 29-check browser
E2E suite) while leaving a clean seam for a future native preview worker.

---

## Architecture at a glance

```
apps/web (React 19 + Vite)
  pages, editor panels, canvas, preview/test stages, code editor (CodeMirror)
  Zustand stores: auth, dashboard, editor, ui
        │  REST + WebSocket
        ▼
apps/server (Express 5, node:sqlite, ws)
  auth, projects, members, invitations, comments, notifications,
  versions, assets, exports, collaboration hub, RBAC
        │
        ▼
packages/core (pure TypeScript)
  document schema + normalization, component registry, layout engine,
  operation log + CRDT-style clocks, history, shared HTML renderer,
  format adapters (JSON/HTML/CSS/JS/Compose/XML/M3/Android/ImGui/SVG)
```

- Canonical model: `NovaDocument` → `Screen` → `NovaNode` tree with typed style, layout,
  typography, effects, states, animation and interactions.
- Documents travel as operations (`node.add`, `node.del`, `node.move`, `node.set`, `screen.*`,
  `doc.*`) with Lamport clocks. The server stores snapshots plus revisions and broadcasts accepted
  operations to every collaborator.
- See [docs/architecture.md](docs/architecture.md) for schemas, API surface, WS protocol,
  permission matrix, export pipeline and the reasoning behind each technology boundary.
- See [docs/format-support.md](docs/format-support.md) for the exact capability matrix.
- See [docs/progress.md](docs/progress.md) for what was verified in this environment and
  [docs/incomplete.md](docs/incomplete.md) for the honest remaining-work list.

---

## Testing

```bash
npm run typecheck        # core + server + web
npm test                 # 38 core + 27 server + 8 web tests
npm run build            # production web bundle
npm run test:e2e         # Playwright E2E against a running server (see below)
```

The E2E suite (`apps/web/e2e/smoke.mjs`) drives a real Chromium browser through: registration,
project creation, layer selection, drag, undo/redo, appearance edits, device preview resizing,
custom device dimensions, test-mode navigation, code generation, a full ZIP export + download,
invitation/acceptance, a second live collaborator, presence, live sync, role downgrade, server-side
403 enforcement, read-only UI and persistence.

```bash
npm run build
npm start                                  # API + built SPA on :12001
npm run test:e2e                           # defaults to http://127.0.0.1:12001
```

Set `NOVA_BASE_URL` / `NOVA_API_URL` to target another instance.

---

## Repository layout

```
apps/web/          React studio, stores, canvas, panels, E2E suite
apps/server/       Express API, SQLite persistence, WebSocket hub, export worker
packages/core/     document model, layout, operations, renderer, format adapters, tests
docs/              architecture, format matrix, progress, incomplete work
data/              local SQLite database and exported archives (git-ignored)
```

## Security notes

- Passwords use scrypt (N=16384, r=8, p=1) with per-user salts and constant-time comparison.
- Session tokens are HMAC-SHA256 JWTs signed with `NOVA_SECRET` (generated per install if unset).
- Every project route and WebSocket message re-checks membership and role; the client never
  supplies its own permissions.
- Auth and share-link joins are rate-limited; invitation identifiers are resolved server-side and
  respect discovery settings.
- Preview/test iframes are sandboxed **without** `allow-same-origin`, so user-authored HTML/JS
  cannot read the studio's session token from `localStorage`.
- Uploads are restricted to image/font MIME types, capped at 9 MB, and served with `nosniff` and a
  sandboxing CSP so an uploaded SVG cannot script the studio origin. Exports are generated in a
  background job and served only to users with access.

## Licence

MIT — see [LICENSE](LICENSE).
