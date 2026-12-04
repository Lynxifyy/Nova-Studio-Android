# Nova Studio v1.1.0 — Native Android edition

This release replaces the Android WebView shell with a **native Kotlin + Jetpack Compose app**.

## Highlights

- **No server setup.** The app opens directly into a local project dashboard. Projects are stored in
  an on-device SQLite database and autosaved. There is no first-run server address prompt.
- **Real native editor.** Drag, resize, 8 px snapping, centre guides, multi-select, layers, lock/hide,
  undo/redo, duplicate, delete and screen management.
- **Material 3 interface.** Dark-first charcoal theme, blue accent, light theme, and the animated
  neon-blue device frame.
- **Deep component inspector.** Position, size, fill, gradients, stroke, radius, opacity, blur,
  glassmorphism, shadows, glow, typography, alignment, states, options, icons and navigation targets.
- **Device preview.** Compact/standard/large phones, tablets, custom width/height/DPI, orientation
  and zoom. The canvas is re-laid out at the selected dimensions.
- **Native test mode.** Compose buttons, switches, checkboxes, radio buttons, sliders, text fields,
  dropdowns and screen navigation. Editing handles disappear.
- **Code and export.** Generated JSON, standalone HTML/CSS and Jetpack Compose source; a real ZIP
  containing project JSON, source, documentation, rendered PNG previews and a manifest.
- **Templates and dashboard.** Blank, Starter, Login and Dashboard templates; search, favourites,
  archive, rename, duplicate, delete and JSON import.

## Nova Cloud

The native app is local-first by default. A build can point at a Nova Cloud endpoint with the
`novaCloudUrl` Gradle property. This release does not ship a public managed endpoint; deploying the
included Node server requires infrastructure credentials. The web studio retains the full accounts,
roles, comments, WebSocket collaboration and cloud project features.

## Verification

- Native Kotlin unit tests: 7 passed.
- `:app:assembleRelease`: successful, signed with the Nova Studio release key.
- APK verified with `apksigner` and `aapt`; package `studio.nova.app`, versionCode 2, versionName
  1.1.0.
- The APK is a native Compose app; no WebView is used.

## Known limitations

- No on-device UI run was possible in the build environment (no emulator/KVM).
- Native accounts, invitations, comments and real-time collaboration are not in this release.
- Generated Compose/HTML is source, not compiled inside the app.
