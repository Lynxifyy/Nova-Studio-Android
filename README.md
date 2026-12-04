# Nova Studio

**Nova Studio** is a visual UI creation studio with two working clients:

- **Native Android app** (`apps/android`) — a Jetpack Compose, Material 3 editor that installs as a
  real APK, stores projects on-device, and needs **no server address**. Design, drag, resize, style,
  preview on phones/tablets, test interactions, read generated code, and export a real ZIP.
- **Web studio** (`apps/web` + `apps/server`) — the full collaborative studio with accounts,
  invitations, roles, WebSockets, comments, cloud projects and multi-format export.

The Android app is local-first by default. A build can record a Nova Cloud endpoint with the
`novaCloudUrl` Gradle property; the web server is the reference implementation of that endpoint.
The Android client does not yet implement account sign-in or cloud sync, so it states that plainly
in Settings. No build prompts users for a server.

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
the dashboard (**Import**) with warnings. Nothing is silently discarded.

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

## Native Android app

`apps/android` is a native Kotlin + Jetpack Compose app (package `studio.nova.app`, API 26+). It is
not a WebView wrapper. It includes:

- a project dashboard with templates, search, favourites, archive, duplicate and delete;
- a native canvas with drag, resize, snapping, multi-select, layers, undo/redo and autosave;
- a Material 3 inspector for layout, fill, gradients, borders, radius, opacity, blur, glass,
  shadows, glow, typography and interactions;
- phone and tablet presets, custom width/height/DPI, orientation and the animated neon-blue frame;
- a native test mode with buttons, switches, checkboxes, sliders, text input, dropdowns and screen
  navigation;
- generated JSON, HTML and Jetpack Compose code;
- a real ZIP export with project JSON, UI document, tokens, component registry, HTML, Compose
  source, documentation, per-screen phone/tablet PNG previews and a manifest, shared through the
  Android share sheet. Preview, asset and documentation inclusion are optional.

Projects live in an on-device SQLite database (`ProjectStore`). There is no server setup screen.
`novaCloudUrl` in `apps/android/gradle.properties` records a Nova Cloud deployment for future sync;
when it is empty the app runs in local-first mode. Either way, projects are stored in local SQLite
and Settings explains the current cloud status instead of claiming a sync that is not implemented.

```bash
cd apps/android
JAVA_HOME=/path/to/jdk-21 ANDROID_HOME=/path/to/android-sdk \
  gradle :app:testDebugUnitTest :app:assembleRelease
```

CI builds and signs the APK, runs the native unit tests, and publishes a release for tags matching
`v*`. See [docs/android.md](docs/android.md). Download the signed APK from
[the latest release](https://github.com/Lynxifyy/Nova-Studio-Android/releases/latest).

## Quick start

Requirements: **Node.js >= 22.5** (tested on 24.22.3) and npm for the web studio. The Android app
needs JDK 21, Android SDK 35 / build-tools 35.0.0 and Gradle 8.9.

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

## Native and web boundaries

Nova Studio has two real renderers, and it is explicit about which one is running:

1. **Android uses native Compose.** The native client renders the canonical document with Compose
   components and an on-device layout pass. Device presets change the real constraints; test mode
   uses actual Compose switches, text fields, sliders and navigation.
2. **The web studio uses its HTML/CSS renderer.** That renderer is the actual layout engine for the
   web canvas, device preview, test mode and web export previews.
3. **Generated formats are still generated source.** Compose, Android XML, Material 3, Dear ImGui and
   SVG exports are text produced by format adapters. They are not compiled inside the product, and
   the format panel labels compatibility previews instead of claiming native execution.
4. **Exports are inspectable.** ZIP archives contain the canonical JSON document, generated source,
   documentation, a manifest and rendered PNG previews. The Android exporter renders previews from
   the document with Android's Canvas; the web exporter uses Chromium.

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
