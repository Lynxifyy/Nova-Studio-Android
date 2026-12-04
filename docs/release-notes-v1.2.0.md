# Nova Studio v1.2.0 — Export, collaboration and hardening

Nova Studio v1.2.0 focuses on the workflows that make the product usable day to day: complete
project export, safer collaboration, faster web loading, and a more faithful Android preview.

## Android app

- **Every screen is exported.** The Android exporter now writes phone and tablet PNG previews for
  every screen, not only the active one.
- **Faithful preview rendering.** Gradient backgrounds and gradient node fills are rendered with
  Android `LinearGradient` instead of falling back to black.
- **Canonical JSON import.** Projects exported by the web studio can be imported into the native app
  and continue editing locally.
- **Better export dialog.** Previews, assets and documentation can be included or excluded per
  export; the result reports file count and size before sharing.
- **Editor fixes.** Corrected modifier order (alpha → blur → shadow → clip → background → glass),
  fixed pointer-gesture ordering so drag/resize and test-mode input do not conflict, and kept the
  animated neon-blue device outline.
- **Platform polish.** System bar icon appearance follows the theme; Android lint is clean
  (0 errors, 6 dependency/resource notices).

## Web studio

- **Faster loading.** Page routes are lazy-loaded and vendor code is split into cacheable chunks.
  Replacing the wildcard Lucide import with an explicit icon map reduced the icon chunk from 570 KB
  to 18 KB.
- **Collaboration feedback.** The editor shows live notification toasts, and the app refreshes
  notifications on focus and every 30 seconds.
- **Comment mentions.** Comments and replies accept `@username`; mentioned collaborators receive a
  real in-app notification.
- **Dashboard polish.** Ambient background, project-card thumbnail treatment, and product version
  1.2.0.
- **Export UX.** Export dialog reports generated files, previews, warnings and archive size, with a
  direct ZIP download.

## Server and security

- **OAuth account linking requires a verified email.** An existing account is never linked to an
  unverified provider email.
- **OAuth state is cookie-bound.** State expires after 10 minutes, is checked against an HttpOnly
  SameSite cookie, and expired rows are pruned.
- **Operation validation walks node trees.** Malformed `node.add` / `node.update` payloads are
  rejected before they reach the document or collaborators.
- **Notification and mention delivery.** Comment activity and `@username` mentions create persistent
  notifications.
- **Bounded rate limiting.** Auth, share-join and collaboration endpoints use bounded in-memory
  buckets.
- **Asset hardening.** Uploads are restricted to image/font MIME types, size-capped, served with
  `nosniff` and a sandbox CSP.

## Verification

- TypeScript tests: **78 passed** (core 42, server 28, web 8).
- Android native unit tests: **7 passed**.
- Browser E2E: **29/29 checks passed** on the production bundle.
- Android lint: **0 errors**, 6 dependency/resource warnings.
- `npm audit`: **0 vulnerabilities**.
- `npm run verify`: clean.
- Release APK: signed with the Nova Studio release key; package `studio.nova.app`, versionCode 3,
  versionName 1.2.0.

## Known limitations

- The Android APK remains local-first: accounts, invitations, comments and live collaboration are in
  the web studio, not the native client.
- No emulator or physical device is available in the build environment; the Android UI is verified
  by compilation, unit tests, lint and signing, not an on-device run.
- Google and Discord OAuth require deployment credentials and were not exercised against live
  providers here. Proton does not expose a general third-party OAuth/OIDC flow.
- Email delivery is not configured; notifications are in-app only.
- The server is single-node SQLite + in-process WebSocket/export jobs, not a horizontally scaled
  deployment.
- Collaboration uses per-property last-writer-wins with Lamport clocks and structural rebasing, not a
  full character-level CRDT.
