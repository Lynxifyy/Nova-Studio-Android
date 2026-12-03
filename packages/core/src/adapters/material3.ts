import type { GeneratedFile, NovaDocument } from '../types.js';
import type { FormatAdapter, GenerateOptions } from './base.js';
import { file, packageFor, pascalCase } from './base.js';
import { composeAdapter } from './compose.js';

function kotlinColor(hex: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 'Color(0xFF4C8DFF)';
  return `Color(0xFF${m[1].toUpperCase()})`;
}

export const material3Adapter: FormatAdapter = {
  id: 'material3',
  label: 'Material Design 3 theme',
  description: 'Material 3 color roles, typography and shape tokens generated from the NOVA design system.',
  renderer: 'compatibility',
  supportsImport: false,
  supportsBidirectional: false,
  limitations: [
    'Generates theme tokens only (no layouts). Combine with the Compose or Android XML export.',
    'Dynamic color (Material You) is opt-in at runtime and cannot be resolved at export time.',
  ],
  generate(doc: NovaDocument, options: GenerateOptions = {}): GeneratedFile[] {
    const pkg = packageFor(doc, options.packageName);
    const dir = `src/main/java/${pkg.replace(/\./g, '/')}/ui/theme`;
    const colors = Object.entries(doc.tokens.colors);
    const role = (key: string) => `Nova${pascalCase(key)}`;
    return [
      file(`${dir}/Color.kt`, `package ${pkg}.ui.theme

import androidx.compose.ui.graphics.Color

${colors.map(([k, v]) => `val ${role(k)} = ${kotlinColor(v)}`).join('\n')}

/** Material 3 role mapping generated from ${doc.name}. */
object NovaColorRoles {
    val primary = ${role('primary')}
    val onPrimary = ${role('onPrimary')}
    val primaryContainer = ${role('primaryContainer')}
    val onPrimaryContainer = ${role('onPrimaryContainer')}
    val surface = ${role('surface')}
    val onSurface = ${role('onSurface')}
    val surfaceVariant = ${role('surfaceContainerHigh')}
    val onSurfaceVariant = ${role('onSurfaceVariant')}
    val outline = ${role('outline')}
    val error = ${role('error')}
}
`),
      file(`${dir}/Type.kt`, `package ${pkg}.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

val NovaTypography = Typography(
    displayLarge = TextStyle(fontFamily = FontFamily.Default, fontWeight = FontWeight.Bold, fontSize = ${doc.tokens.fontSizes.display ?? 44}.sp),
    headlineMedium = TextStyle(fontFamily = FontFamily.Default, fontWeight = FontWeight.SemiBold, fontSize = ${doc.tokens.fontSizes.xl ?? 24}.sp),
    titleMedium = TextStyle(fontFamily = FontFamily.Default, fontWeight = FontWeight.SemiBold, fontSize = ${doc.tokens.fontSizes.md ?? 15}.sp),
    bodyMedium = TextStyle(fontFamily = FontFamily.Default, fontSize = ${doc.tokens.fontSizes.md ?? 15}.sp),
    labelSmall = TextStyle(fontFamily = FontFamily.Default, fontSize = ${doc.tokens.fontSizes.xs ?? 11}.sp)
)
`),
      file(`${dir}/Shape.kt`, `package ${pkg}.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Shapes
import androidx.compose.ui.unit.dp

val NovaShapes = Shapes(
    extraSmall = RoundedCornerShape(${doc.tokens.radii.xs ?? 4}.dp),
    small = RoundedCornerShape(${doc.tokens.radii.sm ?? 8}.dp),
    medium = RoundedCornerShape(${doc.tokens.radii.md ?? 12}.dp),
    large = RoundedCornerShape(${doc.tokens.radii.lg ?? 20}.dp),
    extraLarge = RoundedCornerShape(${doc.tokens.radii.full ?? 28}.dp)
)
`),
      file(`${dir}/Theme.kt`, `package ${pkg}.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable

private val NovaColorScheme = darkColorScheme(
    primary = NovaColorRoles.primary,
    onPrimary = NovaColorRoles.onPrimary,
    primaryContainer = NovaColorRoles.primaryContainer,
    onPrimaryContainer = NovaColorRoles.onPrimaryContainer,
    surface = NovaColorRoles.surface,
    onSurface = NovaColorRoles.onSurface,
    surfaceVariant = NovaColorRoles.surfaceVariant,
    onSurfaceVariant = NovaColorRoles.onSurfaceVariant,
    outline = NovaColorRoles.outline,
    error = NovaColorRoles.error
)

@Composable
fun NovaTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = NovaColorScheme, typography = NovaTypography, shapes = NovaShapes, content = content)
}
`),
      file('design/material3-tokens.json', JSON.stringify({
        source: doc.name,
        colorRoles: doc.tokens.colors,
        typography: doc.tokens.fontSizes,
        shape: doc.tokens.radii,
        spacing: doc.tokens.spacing,
      }, null, 2)),
      file('design/material3-guidelines.md', `# Material 3 guidelines for ${doc.name}

- Primary action color: \`${doc.tokens.colors.primary}\`
- Surface: \`${doc.tokens.colors.surface}\` · On surface: \`${doc.tokens.colors.onSurface}\`
- Corner radius scale: ${Object.entries(doc.tokens.radii).map(([k, v]) => `${k}=${v}px`).join(', ')}
- Typography scale: ${Object.entries(doc.tokens.fontSizes).map(([k, v]) => `${k}=${v}px`).join(', ')}

Use these roles instead of hard-coded colors so the theme stays consistent.
`),
    ];
  },
};

export const androidNativeAdapter: FormatAdapter = {
  id: 'androidNative',
  label: 'Native Android project',
  description: 'A complete Android Studio project structure: Compose screens, theme, manifest, Gradle and resources.',
  renderer: 'compatibility',
  supportsImport: false,
  supportsBidirectional: false,
  limitations: [
    'The project is generated as source files; building it requires an Android SDK and JDK (not bundled).',
    'Compose layout fidelity follows the Compose adapter approximations (blur, icons, image loading).',
    'Package name can be overridden in the export dialog.',
  ],
  generate(doc: NovaDocument, options: GenerateOptions = {}): GeneratedFile[] {
    const files = composeAdapter.generate(doc, options);
    const pkg = packageFor(doc, options.packageName);
    const dir = `src/main/java/${pkg.replace(/\./g, '/')}`;
    files.push(file('src/main/res/values/strings.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${doc.name.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</string>
</resources>
`));
    files.push(file('src/main/res/values/colors.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
${Object.entries(doc.tokens.colors).map(([k, v]) => `    <color name="nova_${k.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)}">${v}</color>`).join('\n')}
</resources>
`));
    files.push(file(`${dir}/NovaApplication.kt`, `package ${pkg}

import android.app.Application

class NovaApplication : Application()
`));
    files.push(file('README.md', `# ${doc.name} — Native Android export

Generated by Nova Studio. Contents:

- \`src/main/java/${pkg.replace(/\./g, '/')}\` — Compose screens, theme and MainActivity.
- \`src/main/AndroidManifest.xml\` — app manifest.
- \`src/main/res\` — strings, colors and theme resources.
- \`configuration/\` — Gradle build files.

## Build

1. Copy \`configuration/build.gradle.kts\` and \`settings.gradle.kts\` to the project root (or \`app/\`).
2. Open the folder in Android Studio with an Android SDK 35 installed.
3. Run \`./gradlew assembleDebug\`.

This container does not ship a JDK or Android SDK, so the export was generated and
validated as source only; it has not been compiled here.
`));
    return files;
  },
};
