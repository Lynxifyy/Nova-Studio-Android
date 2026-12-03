# Format support

All formats share the canonical `NovaDocument` model. Adapters are declared in
`packages/core/src/adapters/index.ts`; each one exposes `renderer`, `supportsImport`,
`supportsBidirectional` and `limitations`, which the code panel and export dialog display.

## Capability matrix

| ID | Label | Code view | Import | Export | Preview | Renderer |
| --- | --- | --- | --- | --- | --- | --- |
| `json` | JSON UI document | ✓ | ✓ lossless | ✓ | ✓ canvas/preview/test | native |
| `html` | HTML | ✓ | ✓ best effort | ✓ | ✓ canvas/preview/test | native |
| `css` | CSS design system | ✓ | — | ✓ | compatibility | compatibility |
| `javascript` | JavaScript runtime | ✓ | — | ✓ | compatibility | compatibility |
| `compose` | Jetpack Compose | ✓ | — | ✓ | compatibility | compatibility |
| `androidXml` | Android XML | ✓ | — | ✓ | compatibility | compatibility |
| `androidNative` | Native Android project | ✓ | — | ✓ | compatibility | compatibility |
| `material3` | Material Design 3 theme | ✓ | — | ✓ | compatibility | compatibility |
| `imgui` | Dear ImGui (C++) | ✓ | — | ✓ | compatibility | compatibility |
| `svg` | SVG | ✓ | — | ✓ | compatibility | compatibility |

“Native” means the preview is produced by the shared renderer that also drives the editor, so the
pixels come from the canonical document. “Compatibility” means the code is real but the preview is
the shared renderer’s approximation, not an execution of that code. There is no Android runtime,
Gradle build or ImGui host in this environment.

## Generated files

| Format | Files |
| --- | --- |
| JSON | `src/ui_document.json`, `design_tokens.json`, `component_registry.json`, `screens.json`, per-screen JSON, `nova-schema.json` |
| HTML | `src/index.html`, per-screen HTML, layout JSON, `styles/nova.css`, `theme.css`, `themes/dark.css`, `src/app.js`, `interactions.json`, `configuration/package.json` |
| CSS | `styles/tokens.css`, `components.css`, `states.css`, `themes/dark.css`, `themes/light.css` |
| JavaScript | `src/nova-runtime.js`, `src/interactions.js`, `src/index.js` |
| Compose | `ui/screens/*Screen.kt`, `MainActivity.kt`, `ui/theme/{Color,Type,Theme}.kt`, `AndroidManifest.xml`, `res/values/themes.xml`, `build.gradle.kts`, `settings.gradle.kts`, `gradle.properties` |
| Android XML | `res/layout/*.xml`, per-node `res/drawable/bg_*.xml`, `values/{colors,strings,themes}.xml`, `AndroidManifest.xml`, `build.gradle.kts` |
| Native Android | Compose screens + manifest + values + Gradle + `NovaApplication.kt` + README |
| Material 3 | `ui/theme/{Color,Type,Shape,Theme}.kt`, `design/material3-tokens.json`, `material3-guidelines.md` |
| Dear ImGui | `include/NovaScreens.h`, `src/NovaScreens.cpp`, `src/main.cpp`, `CMakeLists.txt`, README |
| SVG | one SVG per screen |

The export service prefixes everything with `code/` inside the ZIP and adds `project/`,
`documentation/`, `preview/` and `NOVA_EXPORT_MANIFEST.json`.

## Import behaviour

- **JSON** is lossless: `importFiles` runs `normalizeDocument` and returns the document unchanged
  (unknown fields are preserved by normalization defaults). This is the recommended interchange
  format and the only bidirectional adapter.
- **HTML** maps known elements (div, section, header, nav, button, input, img, h1–h6, p, span, ul/li,
  table, svg, etc.) to Nova nodes. Unknown elements become frames, styles that cannot be represented
  become warnings, and the result is marked `approximate: true`. Imported files are never silently
  discarded: every lossy decision produces a `ValidationIssue`.
- Other formats are **export-only**. The editor says so in the code panel and the export dialog;
  pasting Kotlin/XML/ImGui into Nova is not claimed to work.

## Format-specific limitations (as reported in the UI)

**HTML**
- Navigation, toggles, dialogs and inputs work; native Android APIs do not.
- Glassmorphism relies on CSS `backdrop-filter`, unsupported in some embedded webviews.
- Imported HTML is mapped approximately; unknown elements become frames and are reported.

**CSS / JavaScript**
- CSS alone cannot express hierarchy or interactions; pair it with HTML/JS.
- The runtime executes NOVA interactions (navigate, toggle, dialog, toast) but not arbitrary app
  logic.
- Custom interaction scripts run in the page context; review before shipping.

**Jetpack Compose**
- Generated Kotlin cannot be parsed back into a document.
- Backdrop blur is approximated with translucent surfaces and borders (`RenderEffect` needs API 31+).
- Icons are emitted as `Icons.Default` placeholders.
- Layout is baked at the design size unless nodes use fill constraints.

**Android XML**
- Advanced components (charts, carousels, lists) become placeholder `TextView`s.
- Glassmorphism is approximated with translucent drawable fills.
- Positions are absolute margins at the design size.
- Resource-level export; wire into your own Activity/Fragment.

**Native Android**
- Generated as source; building requires an Android SDK and JDK (not bundled).
- Compose fidelity follows the Compose approximations.
- Package name can be overridden at export.

**Material 3**
- Theme tokens only (no layouts); combine with Compose/XML.
- Dynamic color is opt-in at runtime and cannot be resolved at export time.

**Dear ImGui**
- No native text layout, backdrop blur or CSS-like effects; approximated with flat draws.
- Only simple click navigation; inputs and complex widgets need manual wiring.
- Charts and lists are static shapes.

**SVG**
- Static snapshot: interactions, inputs and animations are not represented.
- Backdrop blur is approximated with translucent fills.
- Multi-line text is rendered as a single line.

## Adding a format

1. Add the id to `FormatId` in `packages/core/src/types.ts` and to the export enum in
   `apps/server/src/app.ts`.
2. Implement `FormatAdapter` under `packages/core/src/adapters/`, including honest `limitations`.
3. Register it in `ADAPTERS` and export it from `adapters/index.ts`.
4. Add a core test that generates the files and asserts the important paths/content.
5. The code panel, export dialog and ZIP builder discover it automatically.
