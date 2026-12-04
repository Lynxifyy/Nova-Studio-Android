# Nova Studio v1.3.0

This release was prepared by an AI agent (OpenHands) on behalf of the Nova Studio project owner.

Nova Studio 1.3.0 is the Android component-customisation and visual-refresh release.

## Highlights

### New launcher icon

- New layered 1024×1024 SVG source with adaptive background, foreground and monochrome layers.
- Density-specific legacy PNGs and a proper circular round icon.
- Dedicated in-app brand mark used in the dashboard and editor header.

### More components

The native component library now includes Label, Chip, FAB, Segmented control, Stepper, Rating,
Stat, Table, Timeline, Banner, Snackbar, Code block, Media, Upload, OTP and Map, with defaults,
descriptions and “new” badges. A new **Showcase** template demonstrates them.

### Double-tap component customiser

Double-tap any canvas layer (or use the toolbar/inspector button) to open a four-tab customiser:

- **Content** — text, raster pictures with persisted access, image fit, icons, options and states.
- **Style** — fill, gradient, border, radius, padding, opacity, blur, rotation, typography,
  letter spacing, shadow, neon glow and glassmorphism with a one-tap glass preset.
- **Layout** — X/Y, width/height, alignment, stacking order, lock and hide.
- **Action** — navigate to a screen, show a message, open a URL or send a notify action in Test mode.

### Visual refresh

- App-mark editor header and a segmented Design / Preview / Test switcher.
- Dotted canvas workspace, ambient radial glow, artboard label and floating zoom controls.
- Dashboard statistics row, clearer project cards and the Showcase template.

### Export

- Pictures picked on-device are copied into `assets/images/` in the ZIP.
- Android Canvas previews render image nodes with cover/contain fit.
- Generated HTML/Compose still does not embed on-device content URIs; this limitation is documented
  in the export information.

## Verification

- 10/10 native Android unit tests.
- Android lint: 0 errors, 8 informational dependency/icon warnings.
- Signed release APK: ~11.4 MB, certificate SHA-256 `0F:4D:B8:EE…`.
- 78/78 TypeScript tests pass.
- No emulator or physical device is available in the build environment, so this release was verified
  by compile, lint, unit tests and APK signature checks rather than an on-device UI run.

## Upgrade notes

This is an in-place update for existing installations. The signing key is unchanged, so users do not
need to uninstall. Projects are stored locally in SQLite and are preserved across the update.
