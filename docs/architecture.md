# Nova Studio — Technical Architecture

This document describes the architecture that is implemented, the constraints that shaped it, and
the extension seams. Read it alongside the code.

---

## 1. Constraints and the technology boundary

The web studio runs on Node.js, npm, Python and Chromium. The native Android client is built with
JDK 21, Android SDK 35 and Gradle 8.9. There is **no Rust toolchain or C++ compiler**, and no
emulator/device is available for runtime UI verification.

| Layer | Implemented with | Why | What it does not do |
| --- | --- | --- | --- |
| Document core | TypeScript (`packages/core`) | Runs in browser and server, so one model, layout engine, op log and adapter set is shared. No Rust toolchain exists. | No native SIMD/GC tuning. Types and op semantics are kept Rust-portable. |
| Studio UI | React 19 + Vite + Zustand + CodeMirror | Fast iteration, strong typing, mature editor primitives, Material-style theming. | Not a native desktop shell; it is a browser app. |
| Server | Express 5 + `node:sqlite` + `ws` | No external services to provision; SQLite ships with Node 22+; single-node is enough for local-first collaboration. | Not horizontally scaled. The hub is single-process. |
| Rendering | Shared HTML/CSS renderer, Chromium for export PNGs | One deterministic engine drives canvas, device preview, test mode and previews. Real DOM text metrics and real CSS blur/shadows. | It is **not** a Compose/Android renderer. |
| Native Android client | Kotlin + Jetpack Compose (`apps/android`) | A real APK with a native editor, local SQLite persistence, Compose test mode and on-device rendering. No WebView, no server prompt. | Not yet account/collaboration-capable; no emulator run in this environment. |
| Generated Android | Kotlin/XML/Gradle/SVG/C++ text from adapters | Real, inspectable source produced by the web studio. | Generated projects are not compiled by the product. |
| Export previews | Playwright Chromium | Screenshots come from the real document at requested device sizes/DPR. | If Chromium is missing the job reports failure; no placeholder PNGs. |

### The native-preview seam

The native Android client renders the canonical document with Compose and a real on-device layout
pass. In the web studio, `FormatAdapter.renderer` is `'native'` only for JSON and HTML because those
are rendered by the shared HTML engine. Compose, Android XML, Material 3, native Android, ImGui, CSS,
JavaScript and SVG declare `'compatibility'` there. A future native worker (emulator, Skia, ImGui
harness) can consume the same `NovaDocument` and replace the compatibility stage without touching
editor, persistence or collaboration.

---

## 2. Canonical document model

`packages/core/src/types.ts`:

```
NovaDocument
├── schema: 'nova.document', version: 1
├── id, name, createdAt, updatedAt
├── format: FormatId
├── device: DeviceSpec { class, name, width, height, dpi, pixelRatio, orientation, safeArea, scale }
├── tokens: DesignTokens { colors, typography, spacing, radii, shadows, breakpoints }
├── screens: Screen[]
│   ├── id, name, width, height, background, mode
│   └── nodes: NovaNode[]
├── activeScreenId
├── assets: AssetRef[]
├── components: ReusableComponent[]
└── meta { description, tags, author, generator }
```

`NovaNode` is a typed tree:

- **Identity**: `id`, `type`, `name`, `screenId`, `order` (fractional sort key), `locked`,
  `hidden`, `children`.
- **Geometry**: `frame`, min/max sizes, `constraints`, `layout { mode: absolute|row|column|grid,
  gap, padding, align, justify, wrap, columns, responsive }`.
- **Appearance**: `style { fill, gradient, stroke, strokeWidth, radius, cornerRadii, opacity,
  blur, shadows[], glow, blendMode, clipContent, glass, noise, material, backdrop, image }`.
- **Typography**: `text { value, fontFamily, fontSize, fontWeight, lineHeight, letterSpacing,
  align, color, maxLines, decoration, transform }`.
- **Behaviour**: `states { hover, pressed, focus, disabled, loading }`, `animation`, `interactions`,
  `props`, per-breakpoint `responsive` overrides.

`normalizeDocument` is defensive: unknown input becomes a valid document, defaults are filled, ids
are repaired, screens are guaranteed non-empty, and legacy text nodes migrate to non-clipping.
Corrupt JSON from disk or API cannot crash the editor.

The registry (`registry.ts`) defines every built-in type, category, defaults, state presets and
inspector schema. Adding a component is a registry entry plus an optional renderer branch.

---

## 3. Layout engine

`computeLayout(screen, doc)` returns absolute rectangles for every visible node. It supports
absolute frames, row/column flow with gap/padding/align/justify/wrap, grid columns, min/max
constraints, fractional z-order, hidden/locked nodes and responsive overrides.

Canvas, device preview, test mode and export previews all call this engine through the shared
renderer, so one change in the model appears everywhere.

---

## 4. Operations, history and concurrency

Documents are never mutated directly by the UI. Edits become operation drafts:

```
node.add  { screenId, parentId, node, order }
node.del  { id }
node.move { screenId, parentId, order }
node.set  { id, path, value }        // "style.fill", "text.value", "frame"
screen.add / screen.del / screen.set
doc.set / doc.replace
```

- `applyDrafts(state, drafts)` applies them, stamps a Lamport `clock { l, s }` and returns forward
  ops plus inverses.
- `HistoryStack` stores `{ label, forward, inverse }`; undo applies inverses, redo re-applies
  forwards. History is local and capped (120 entries).
- `applyRemote(state, op)` merges remote ops:
  - `node.set` compares clocks **per property path**, so edits to different properties of the same
    node both survive (per-property last-writer-wins).
  - `node.add`/`node.del`/`node.move` apply against current state; missing parents fall back to the
    screen root and deletes are idempotent.
  - `doc.replace` is reserved for snapshot restore/recovery.
- Fractional order keys (`order.ts`) allow inserts between any two siblings without renumbering.
- Site ids are per browser tab (`sessionStorage`), so two tabs are independent replicas.

**Conflict policy:** per-property LWW with Lamport ordering for scalars; structural edits rebased
against current state. It is not a full text CRDT: simultaneous edits to the same scalar resolve
predictably (higher clock wins, site id breaks ties) and one value is intentionally lost. Details
in [incomplete.md](incomplete.md).

Offline: when the WebSocket is unavailable, ops queue in memory and in a per-project
`localStorage` backup; `saveNow` drains them through `POST /api/projects/:id/sync`. On reconnect the
hub sends `init` with the authoritative document, queued ops re-apply and push, and a mismatch
triggers a snapshot refresh.

---

## 5. Shared renderer

`packages/core/src/render/html.ts` and `css.ts` turn a screen into a standalone HTML document:

- semantic elements per node type;
- inline CSS from the same token/style model, including gradients, multiple/inset shadows, glow,
  blend modes, clipping, noise overlays and glassmorphism (`backdrop-filter`, tint layer, specular
  border, highlight gradient);
- hover/pressed/focus/disabled/loading rules;
- a small vanilla JS runtime for test mode: navigation, toggles, checkboxes, radios, sliders,
  dropdowns, text entry, dialogs, scroll containers, state transitions and animation triggers;
- deterministic output: no random ids, stable order, escaped text/attributes.

Preview iframes are sandboxed with `allow-scripts` but **without** `allow-same-origin`, so
user-authored HTML/JS cannot read the studio token or touch the parent DOM. Test mode is a one-way
simulation; nothing is posted back to the parent.

---

## 6. Format adapters

`FormatAdapter` (`packages/core/src/adapters/base.ts`):

```ts
interface FormatAdapter {
  id: FormatId;
  label: string;
  description: string;
  renderer: 'native' | 'compatibility';
  supportsImport: boolean;
  supportsBidirectional: boolean;
  limitations: string[];
  generate(doc, options): GeneratedFile[];
  importFiles?(files): { doc, warnings, approximate };
}
```

Implemented: JSON, HTML, CSS, JavaScript, Jetpack Compose, Android XML, Material 3, native Android,
Dear ImGui, SVG. Generators return a virtual file tree used by the code panel, the export ZIP and
the API. Import exists for JSON (lossless) and HTML (best effort, emits `ValidationIssue` warnings);
the others are export-only and say so. See [format-support.md](format-support.md).

The code panel is CodeMirror with highlighting, line numbers, folding, search/replace, file tabs,
validation messages, copy/download and split preview. Visual edits regenerate code; the editor
warns before switching formats would discard unsaved code edits.

---

## 7. Server

### Storage

`data/nova.db` (SQLite, WAL):

| Table | Purpose |
| --- | --- |
| `users` | account, scrypt hash, profile, discovery flags |
| `projects` | owner, `doc_json`, clocks, lamport, `rev`, format, status, favourite/archive, thumbnail, settings |
| `project_members` | `(project_id, user_id, role)` |
| `invitations` | pending/accepted/declined invites, role, inviter |
| `invite_links` | share-link token, role, revocation |
| `comments` | project/screen/node anchored threads, replies, mentions, resolved |
| `notifications` | user inbox, type, payload, read state |
| `versions` | named snapshots + author |
| `assets` | per-project blobs (name, mime, bytes) |
| `oauth_states` | short-lived OAuth state cookies |

Exports are written to `data/exports/<jobId>/` and tracked in memory by `exportService`.

### REST surface

```
POST   /api/auth/register | login          GET /api/auth/me
PATCH  /api/auth/profile                    GET /api/auth/providers
GET    /api/auth/oauth/:provider/start|callback
GET    /api/users/search?q=                 GET /api/users/:username

GET    /api/projects                        POST /api/projects
POST   /api/projects/import                 (JSON/HTML files -> new project)
GET    /api/projects/:id                    PATCH/DELETE /api/projects/:id
POST   /api/projects/:id/duplicate          POST /api/projects/:id/sync
GET    /api/projects/:id/members            PATCH/DELETE /api/projects/:id/members/:userId
GET/POST/DELETE /api/projects/:id/invitations
GET    /api/invitations                     POST /api/invitations/:id/accept|decline
POST   /api/projects/:id/share-links        GET/DELETE .../share-links[/:linkId]
POST   /api/share/:token/join

GET/POST /api/projects/:id/comments         PATCH/DELETE .../comments/:commentId
GET    /api/notifications                   POST /api/notifications/read
GET/POST /api/projects/:id/versions         POST .../versions/:versionId/restore
GET/POST /api/projects/:id/assets           GET/DELETE .../assets/:assetId
POST   /api/projects/:id/exports            GET .../exports
GET    /api/exports/:jobId                  GET /api/exports/:jobId/download
GET    /api/health
```

Every project route runs `requireAuth` then `guard(db, capability)`, which resolves the caller's
role from `project_members` (owner implicit) and checks a capability matrix. Bodies are validated
with Zod; errors are structured `{ error }` and never include secrets.

### WebSocket protocol

`GET /ws` upgrade, then `{ type: 'join', projectId, token }`.

Server → client: `init { doc, rev, role, capabilities, members, presence }`, `ops { ops, rev, by }`,
`ack`, `presence { users }`, `snapshot`, `notification`, `comment`, `error { code, message }`,
`pong`.

Client → server: `join`, `ops`, `selection`, `editing`, `cursor`, `ping`, `comment`.

Every message re-checks membership and role: viewers get `error: read-only`, unauthenticated sockets
`error: auth`, non-members `error: forbidden`. Ops are schema-checked and their node trees are walked
(depth/count capped) before they apply to the room state, persist with a new `rev`, and broadcast to
everyone except the sender. Presence carries selection, editing node and cursor, and is broadcast on
join/leave and on each presence message.

### Roles and capabilities

| Capability | Owner | Admin | Editor | Commenter | Viewer |
| --- | --- | --- | --- | --- | --- |
| view | yes | yes | yes | yes | yes |
| edit document | yes | yes | yes | no | no |
| comment | yes | yes | yes | yes | no |
| invite | yes | yes | no | no | no |
| manage members/settings | yes | yes | no | no | no |
| delete project | yes | no | no | no | no |
| export (policy) | yes | yes | yes* | no | no |

\* additionally gated by the project's `settings.exportRole` policy.

---

## 8. Export pipeline

1. Client posts `{ format, screenIds, includePreviews, includeAssets, includeDocs, name,
   previewTargets }`.
2. `exportService` creates a job, generates files with the selected adapter (plus JSON project
   files, tokens, registry, metadata and documentation), then renders previews:
   - Chromium/Playwright loads the standalone HTML for each screen at each target (phone
     portrait/landscape, tablet, custom) and screenshots the screen element;
   - PNGs land under `preview/<device>/` and are recorded in `preview_manifest.json`.
3. Files are zipped with `fflate`, preserving paths. The manifest lists every entry, format
   capabilities, preview targets, sizes and warnings.
4. Progress (`queued → generating → rendering → zipping → complete|error`) is polled by the dialog;
   the download endpoint streams the ZIP only to users with access.
5. If Chromium is unavailable or a screen fails to render, the job reports failure and omits the
   preview rather than fabricating one.

Archive layout is in the README and in generated `documentation/export_information.md`.

---

## 9. Local-first behaviour

- Every committed edit writes a debounced backup (`nova.backup.<projectId>`) with document,
  revision and timestamp. A newer backup is offered for recovery on open.
- Server saves are debounced (1.4 s) and retried from the offline queue.
- The WebSocket reconnect loop uses capped exponential backoff and re-joins automatically.
- Snapshots (`POST /versions`) provide named restore points; restore is itself an operation, so it
  propagates and is undoable.
- The dashboard and project list work from the API; if the API is unreachable the app shows an
  offline state instead of silently losing edits.

---

## 10. Security model

- scrypt password hashing with per-user salt and constant-time comparison.
- HMAC-SHA256 session tokens (`NOVA_SECRET`, generated per install if absent), 7-day expiry.
- OAuth state is random, stored server-side, bound to an HttpOnly SameSite cookie and expires after
  10 minutes; provider tokens are not persisted. Provider accounts are linked to an existing Nova
  account only when the provider reports the email as verified.
- Authorization is always server-side (REST guard + WS checks). Hiding UI is cosmetic only.
- Share links are random tokens with a role cap; joining requires an authenticated account.
- Assets are MIME-restricted (images/fonts), size-capped, and served with `nosniff` plus a
  sandboxing CSP.
- Preview iframes are sandboxed without same-origin; exported HTML contains no studio secrets.
- Zod validation on every body; prepared SQL statements; rate limits on auth and share-join.
- Import accepts at most 50 text files, 8 MB each, and rejects malformed documents without creating
  a project.

---

## 11. Testing strategy

- `packages/core/test/*`: normalization/corruption, layout, op inverses, history, renderer, all
  adapters, validation (42 tests).
- `apps/server/test/server.test.ts`: auth, discovery, project CRUD/import/sync, RBAC, invitations,
  share links, comments/mentions, notifications, versions, assets (MIME/CSP), export ZIP contents,
  WebSocket auth/read-only, malformed op rejection, live ops (28 tests).
- `apps/web/test/editor-store.test.ts`: add/delete/duplicate/group/ungroup/reorder, frame/style,
  undo/redo, autosave fallback, screens (8 tests).
- `apps/web/e2e/smoke.mjs`: 29 browser checks covering the definition-of-done workflow, import,
  collaboration, role enforcement and export (see [progress.md](progress.md)).

---

## 12. Extension seams

- **New format**: add the id to `FormatId` and the export enum, implement `FormatAdapter`, register
  it in `ADAPTERS`, add a core test. The code panel, export dialog and ZIP builder pick it up.
- **New component**: add a registry entry with defaults and inspector schema; add a renderer branch
  if it needs custom markup.
- **New auth/cloud provider**: extend the provider registry and `oauth_states`; the UI reads
  `/api/auth/providers` and disables unconfigured providers with a reason.
- **Scaling collaboration**: `hub.ts` is the only stateful real-time component. Replace its
  in-process rooms with Redis pub/sub or a CRDT service; the protocol stays the same.
- **Native preview**: implement a renderer that consumes `NovaDocument` and returns screenshots;
  flip the adapter's `renderer` to `'native'` only when it is genuinely native.
