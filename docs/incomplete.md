# Incomplete and unverifiable work

This is the explicit list promised by the build brief. Nothing here is silently mocked in the
product; each item is either declared in the UI, reported by an API, or absent.

## 1. Native technology stacks

- **Rust core not built.** The container has no `cargo`/`rustc`. The canonical model, operations,
  layout, renderer and adapters are TypeScript so they run identically in the browser and on the
  server. The types and operation semantics are deliberately Rust-portable (`packages/core` has no
  DOM dependency except the renderer module). A Rust port would replace `packages/core` behind the
  same JSON schema and op protocol.
- **C++/Dear ImGui runtime not built.** The ImGui adapter emits real `NovaScreens.h/.cpp`,
  `main.cpp` and `CMakeLists.txt`, but no C++ compiler is available here to build them and no ImGui
  host is bundled. The preview is the shared HTML renderer and is labelled compatibility.
- **The native Android client is built, but not device-tested.** `apps/android` is a real Compose app
  and its release APK compiles, packages and signs. No emulator or physical device is available, so
  the UI has not been exercised on-device here. The native unit tests cover templates, the component
  registry, serialization and code generation.
- **Generated Android projects are still source.** Compose/XML/Material 3 output from the web studio
  is text produced by adapters; those generated projects are not compiled by the product. The native
  client's own Kotlin is compiled, but generated Compose files are not compiled inside the app.
- **Two renderers, clearly separated.** The native client renders with Compose. The web studio uses
  its shared HTML/CSS renderer. Generated Compose/XML/ImGui/SVG previews are labelled compatibility
  previews; there is no hidden native execution.

## 2. Native Android client

- **No accounts or collaboration in the APK.** The native client is local-first. Discovery,
  invitations, roles, comments and WebSocket presence remain in the web studio/server. The native
  `NovaProject` and SQLite store are structured for a future sync client.
- **No managed Nova Cloud endpoint is deployed.** `novaCloudUrl` is a build-time seam. Deploying
  `apps/server` needs a host, database and OAuth credentials that are not present here.
- **No on-device UI test run.** Compose compiles and the APK signs, but this environment has no KVM,
  emulator or device, so runtime behaviour is verified by build, unit tests and static inspection.
- **Component parity has gaps.** The native renderer now covers the expanded catalog (including
  label, chip, FAB, segmented control, stepper, rating, stat, table, timeline, banner, snackbar, code,
  media, upload, OTP and map) and the customiser exposes content, style, layout and actions. Multiple
  shadows, per-corner radii, blend modes and an animation timeline are still web-only; the Android
  inspector exposes one shadow and a uniform corner radius.
- **Pictures are raster only.** The Android picker accepts PNG/JPEG/WebP/GIF and persists read access.
  SVG import is not parsed on-device, and generated HTML/Compose code does not embed content URIs;
  original files are copied to `assets/images/` in the ZIP instead.
- **Export previews are model renders.** The Android exporter draws previews with Android Canvas,
  not a screenshot of the Compose view. This is real rendering from the document but not a pixel
  capture of the editor.
- **Generated Compose is a starting point.** It is not compiled or round-tripped back into the
  document.

## 3. Collaboration semantics

- **Not a full text CRDT.** Concurrent scalar edits use per-property last-writer-wins with Lamport
  clocks; structural edits are rebased. Simultaneous edits to the *same property* resolve
  predictably but one edit is lost by design. There is no character-level merge, no intention
  preservation for text, and no undo of remote operations.
- **Offline merge is op replay, not state-based CRDT merge.** If two clients edit offline for a long
  time, reconnection replays queued ops against the current server document. Conflicting scalar
  values resolve by clock, but there is no three-way diff UI.
- **No live text co-editing inside the canvas.** Text is edited through the inspector; there is no
  in-canvas caret or collaborative text editor.
- **Presence cursors are point coordinates** broadcast at pointer-move frequency; they are not
  interpolated or throttled adaptively.

## 4. Accounts and notifications

- **Proton sign-in is not implemented.** Proton does not offer a general third-party OAuth/OIDC
  flow. `GET /api/auth/providers` reports it as unsupported with a reason; no fake login exists.
- **Google/Discord require credentials.** The OAuth code paths are real, but without
  `GOOGLE_CLIENT_ID/SECRET` or `DISCORD_CLIENT_ID/SECRET` the buttons are disabled with an
  explanation. They were not exercised against live providers in this environment.
- **No email delivery.** Invitations, mentions and permission changes create in-app notifications
  only. No SMTP/provider integration is configured, so “email notifications where supported” is not
  claimed.
- **No account deletion / GDPR export flow.** Profile editing and discovery settings exist; full
  account lifecycle tooling does not.

## 5. Server and infrastructure

- **Single-node only.** SQLite, an in-process WebSocket hub and an in-memory export job map. There is
  no Redis, PostgreSQL, object storage, message queue or horizontal scaling. The seams are
  documented (`hub.ts`, `exportService.ts`).
- **No production deployment hardening.** TLS termination, reverse proxy, backups, retention and
  observability are deployment concerns not included.
- **Exports run in-process.** A large export blocks a server worker thread; there is no external job
  queue, cancellation API or retention cleanup.
- **Assets are SQLite blobs.** No CDN, image optimisation, virus scanning or deduplication. MIME and
  size are validated, and responses are sandboxed, but content is not sanitised beyond that.
- **Rate limiting is in-memory** and per-process (auth and share-join endpoints).

## 6. Collaboration features

- **Commenter “suggest changes” is not a suggestion workflow.** Commenters can comment and reply but
  cannot propose patch-style edits that the owner applies. There is no suggestion diff.
- **Comments can be orphaned.** Comments are anchored to `screenId`/`nodeId`; deleting the node
  leaves the comment in the project thread with its old anchor rather than migrating or deleting it.
- **Mentions are in-app only** and resolve against discovered users; no email/push.
- **No custom per-role permission matrix editor.** Project policy currently exposes export
  permission (`settings.exportRole`) and role assignment; arbitrary per-capability overrides are not
  editable in the UI.
- **No ownership transfer UI.** The data model supports owner changes at the repository level, but
  the sharing dialog does not expose a transfer action.

## 7. Editor depth

- **No animation timeline UI.** Animation presets, durations, delays, easing and loop are editable;
  a keyframe timeline is not.
- **No component-variant editor.** States (hover/pressed/focus/disabled/loading) and reusable
  component definitions exist; a Figma-style variant matrix is not implemented.
- **Responsive breakpoints are model-level.** The document supports per-breakpoint overrides and the
  renderer applies them; there is no dedicated breakpoint authoring panel.
- **No SVG import.** SVG is export-only. Image/font assets can be uploaded; SVG files are not parsed
  into nodes.
- **No plugin loader.** The adapter/component registries are the extension seams, but there is no
  runtime plugin sandbox, marketplace or third-party manifest execution.
- **No multi-user text editing of generated code.** The code view is generated output; editing it
  does not feed back into the document (JSON import is the supported round-trip).

## 8. Quality and testing gaps

- **Chromium-only E2E.** Playwright runs Chromium here; Firefox/WebKit, touch gestures, mobile
  viewports and screen readers were not exercised.
- **No visual regression snapshots.** Export previews are checked for existence/dimensions, not
  pixel-diffed against baselines.
- **No load/performance tests.** Layout and rendering are synchronous; very large documents (tens of
  thousands of nodes) may need worker offload and layer virtualisation.
- **Accessibility is designed but not audited.** Focus styles, keyboard shortcuts, labels and
  contrast-aware tokens exist; a full WCAG audit and screen-reader pass remain.
- **No fuzzing of the operation log.** Normalization is defensive and tested against malformed input,
  but concurrent op fuzzing is not part of the suite.

## 9. Export limits

- **Previews need Chromium.** If Playwright/Chromium is unavailable, the export reports that previews
  could not be generated and produces no PNGs (never placeholders).
- **Compatibility formats are approximations.** See `docs/format-support.md`; each adapter lists its
  losses in the UI and manifest.
- **No native Android project build verification.** Gradle files are generated but never executed.
- **No custom preview resolution UI beyond device targets.** Phone/tablet/custom targets and DPR are
  supported; arbitrary per-target pixel dimensions are limited to the custom device fields.

## 10. Product polish still worth doing

- Thumbnails are generated as SVG previews of the active screen on save; raster thumbnails and
  per-screen gallery covers are not.
- Onboarding, sample projects and a template marketplace are minimal (starter templates only).
- No telemetry, crash reporting or usage analytics (intentional for a local-first tool).
- Light theme is complete but the dark theme received the most design attention.
