import type { DesignTokens, GeneratedFile, NovaDocument, NovaNode, Screen, Shadow } from '../types.js';
import type { FormatAdapter, GenerateOptions } from './base.js';
import { file, packageFor, pascalCase, slugify } from './base.js';
import { resolveColor } from '../layout.js';

function colorExpr(input: string | undefined, tokens: DesignTokens, fallback = '#000000'): string {
  const value = resolveColor(input ?? fallback, tokens).trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value);
  if (hex) {
    let raw = hex[1];
    if (raw.length === 3) raw = raw.split('').map((c) => c + c).join('');
    if (raw.length === 6) return `Color(0xFF${raw.toUpperCase()})`;
    return `Color(0x${raw.toUpperCase()})`;
  }
  const rgba = /rgba?\(([^)]+)\)/.exec(value);
  if (rgba) {
    const parts = rgba[1].split(',').map((p) => parseFloat(p.trim()));
    const [r, g, b] = parts;
    const a = parts.length > 3 ? parts[3] : 1;
    return `Color(red = ${Math.round(r)}, green = ${Math.round(g)}, blue = ${Math.round(b)}, alpha = ${Math.round(a * 255)})`;
  }
  const named: Record<string, string> = {
    transparent: 'Color.Transparent',
    white: 'Color.White',
    black: 'Color.Black',
  };
  return named[value.toLowerCase()] ?? 'Color(0xFF1C1F26)';
}

function shapeExpr(radius: number | [number, number, number, number]): string {
  if (Array.isArray(radius)) {
    const [tl, tr, br, bl] = radius;
    return `RoundedCornerShape(topStart = ${tl}.dp, topEnd = ${tr}.dp, bottomEnd = ${br}.dp, bottomStart = ${bl}.dp)`;
  }
  return radius >= 999 ? 'CircleShape' : `RoundedCornerShape(${radius}.dp)`;
}

function brushExpr(node: NovaNode, tokens: DesignTokens): string | null {
  const gradient = node.style.gradient;
  if (!gradient) return null;
  const colors = gradient.stops.map((s) => colorExpr(s.color, tokens)).join(', ');
  if (gradient.type === 'radial') return `Brush.radialGradient(colors = listOf(${colors}))`;
  if (gradient.type === 'conic') return `Brush.sweepGradient(colors = listOf(${colors}))`;
  return `Brush.linearGradient(colors = listOf(${colors}))`;
}

function shadowElevation(shadows: Shadow[]): number | null {
  const outer = shadows.find((s) => !s.inset);
  if (!outer) return null;
  return Math.max(1, Math.round(outer.blur / 2));
}

interface KotlinCtx {
  tokens: DesignTokens;
  imports: Set<string>;
  packageName: string;
  screenIds: Map<string, string>;
}

function modifierFor(node: NovaNode, ctx: KotlinCtx, parentMode: string | null): string {
  const parts: string[] = ['Modifier'];
  const width = Math.round(node.frame.width);
  const height = Math.round(node.frame.height);
  if (parentMode === null || parentMode === 'absolute') {
    if (node.frame.x !== 0) parts.push(`offset(x = ${Math.round(node.frame.x)}.dp, y = ${Math.round(node.frame.y)}.dp)`);
    else if (node.frame.y !== 0) parts.push(`offset(x = 0.dp, y = ${Math.round(node.frame.y)}.dp)`);
    parts.push(`size(width = ${width}.dp, height = ${height}.dp)`);
  } else if (parentMode === 'grid') {
    parts.push(`fillMaxWidth()`);
    parts.push(`height(${height}.dp)`);
  } else {
    parts.push(`size(width = ${width}.dp, height = ${height}.dp)`);
  }
  const brush = brushExpr(node, ctx.tokens);
  const glass = node.style.glass;
  if (brush) {
    parts.push(`background(brush = ${brush}, shape = ${shapeExpr(node.style.radius)})`);
  } else if (node.type !== 'group' && node.style.fill !== 'transparent') {
    const alpha = glass?.enabled ? glass.tintOpacity : 1;
    const fill = glass?.enabled ? glass.tint : node.style.fill;
    parts.push(alpha < 1
      ? `background(color = ${colorExpr(fill, ctx.tokens)}.copy(alpha = ${alpha}f), shape = ${shapeExpr(node.style.radius)})`
      : `background(color = ${colorExpr(fill, ctx.tokens)}, shape = ${shapeExpr(node.style.radius)})`);
  }
  if (node.type !== 'group') parts.push(`clip(${shapeExpr(node.style.radius)})`);
  const borderWidth = Math.max(node.style.strokeWidth, glass?.enabled ? 1 : 0);
  if (borderWidth > 0) {
    const borderColor = glass?.enabled
      ? `Color.White.copy(alpha = ${glass.borderOpacity}f)`
      : colorExpr(node.style.stroke, ctx.tokens);
    parts.push(`border(width = ${borderWidth}.dp, color = ${borderColor}, shape = ${shapeExpr(node.style.radius)})`);
  }
  const elevation = shadowElevation(node.style.shadows);
  if (elevation) parts.push(`shadow(elevation = ${elevation}.dp, shape = ${shapeExpr(node.style.radius)}, clip = false)`);
  if (node.style.effects.opacity !== 1) parts.push(`alpha(${node.style.effects.opacity}f)`);
  if (node.style.effects.blur > 0) parts.push(`blur(${Math.max(1, Math.round(node.style.effects.blur))}.dp)`);
  return parts.join('\n        .');
}

function textAlignExpr(align: string): string {
  return align === 'center' ? 'TextAlign.Center' : align === 'right' ? 'TextAlign.End' : 'TextAlign.Start';
}

function fontWeightExpr(weight: number): string {
  if (weight >= 800) return 'FontWeight.ExtraBold';
  if (weight >= 700) return 'FontWeight.Bold';
  if (weight >= 600) return 'FontWeight.SemiBold';
  if (weight >= 500) return 'FontWeight.Medium';
  if (weight <= 300) return 'FontWeight.Light';
  return 'FontWeight.Normal';
}

function kstring(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$').replace(/\n/g, '\\n')}"`;
}

function optionList(node: NovaNode, key: string): string[] {
  const raw = node.props[key];
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string') return raw.split(',').map((s) => s.trim()).filter(Boolean);
  return [];
}

function composeNode(node: NovaNode, ctx: KotlinCtx, parentMode: string | null, level: number): string[] {
  if (node.hidden) return [];
  const pad = '    '.repeat(level);
  const lines: string[] = [];
  const modifier = modifierFor(node, ctx, parentMode);
  const comment = `${pad}// ${node.name} (${node.type})`;
  const navigateTarget = node.interactions.find((i) => i.action.type === 'navigate');
  const onClick = navigateTarget && navigateTarget.action.type === 'navigate'
    ? `onClick = { onNavigate(${kstring(navigateTarget.action.screenId)}) }`
    : 'onClick = {}';

  const textBlock = (indentLevel: number, align: string) => {
    if (!node.text) return [];
    const t = node.text;
    const p = '    '.repeat(indentLevel);
    return [
      `${p}Text(`,
      `${p}    text = ${kstring(t.value)},`,
      `${p}    color = ${colorExpr(t.color, ctx.tokens)},`,
      `${p}    fontSize = ${t.fontSize}.sp,`,
      `${p}    fontWeight = ${fontWeightExpr(t.fontWeight)},`,
      `${p}    letterSpacing = ${t.letterSpacing}.sp,`,
      `${p}    lineHeight = ${Math.round(t.fontSize * t.lineHeight)}.sp,`,
      `${p}    textAlign = ${textAlignExpr(align)},`,
      `${p}    modifier = Modifier.fillMaxWidth()`,
      `${p})`,
    ];
  };

  const containerWrap = (open: string, close: string, body: string[]) => {
    lines.push(`${pad}${comment}`);
    lines.push(`${pad}${open}`);
    lines.push(...body);
    lines.push(`${pad}${close}`);
  };

  switch (node.type) {
    case 'text': {
      lines.push(`${pad}${comment}`);
      lines.push(`${pad}Text(`);
      lines.push(`${pad}    text = ${kstring(node.text?.value ?? '')},`);
      lines.push(`${pad}    modifier = ${modifier},`);
      lines.push(`${pad}    color = ${colorExpr(node.text?.color, ctx.tokens)},`);
      lines.push(`${pad}    fontSize = ${node.text?.fontSize ?? 16}.sp,`);
      lines.push(`${pad}    fontWeight = ${fontWeightExpr(node.text?.fontWeight ?? 400)},`);
      lines.push(`${pad}    textAlign = ${textAlignExpr(node.text?.align ?? 'left')},`);
      lines.push(`${pad}    letterSpacing = ${node.text?.letterSpacing ?? 0}.sp,`);
      lines.push(`${pad}    lineHeight = ${Math.round((node.text?.fontSize ?? 16) * (node.text?.lineHeight ?? 1.4))}.sp`);
      lines.push(`${pad})`);
      return lines;
    }
    case 'button':
    case 'fab':
    case 'chip': {
      const shape = shapeExpr(node.style.radius);
      const fill = colorExpr(node.style.fill === 'transparent' ? '$primary' : node.style.fill, ctx.tokens);
      lines.push(`${pad}${comment}`);
      lines.push(`${pad}Button(`);
      lines.push(`${pad}    ${onClick},`);
      lines.push(`${pad}    modifier = ${modifier},`);
      lines.push(`${pad}    shape = ${shape},`);
      lines.push(`${pad}    colors = ButtonDefaults.buttonColors(containerColor = ${fill}),`);
      lines.push(`${pad}    contentPadding = PaddingValues(0.dp)`);
      lines.push(`${pad}) {`);
      if (node.icon && node.icon.position === 'leading') {
        lines.push(`${pad}    // leading icon: ${node.icon.name} (map to Icons.Default.* or your icon set)`);
      }
      lines.push(...textBlock(level + 1, 'center'));
      lines.push(`${pad}}`);
      return lines;
    }
    case 'switch': {
      lines.push(`${pad}${comment}`);
      lines.push(`${pad}Row(verticalAlignment = Alignment.CenterVertically, modifier = ${modifier}) {`);
      lines.push(...textBlock(level + 1, 'left'));
      lines.push(`${pad}    Switch(checked = ${node.props.checked !== false}, onCheckedChange = {})`);
      lines.push(`${pad}}`);
      return lines;
    }
    case 'checkbox': {
      lines.push(`${pad}${comment}`);
      lines.push(`${pad}Row(verticalAlignment = Alignment.CenterVertically, modifier = ${modifier}) {`);
      lines.push(`${pad}    Checkbox(checked = ${node.props.checked !== false}, onCheckedChange = {})`);
      lines.push(...textBlock(level + 1, 'left'));
      lines.push(`${pad}}`);
      return lines;
    }
    case 'radio': {
      lines.push(`${pad}${comment}`);
      lines.push(`${pad}Row(verticalAlignment = Alignment.CenterVertically, modifier = ${modifier}) {`);
      lines.push(`${pad}    RadioButton(selected = ${node.props.checked === true}, onClick = {})`);
      lines.push(...textBlock(level + 1, 'left'));
      lines.push(`${pad}}`);
      return lines;
    }
    case 'slider': {
      lines.push(`${pad}${comment}`);
      lines.push(`${pad}Column(modifier = ${modifier}) {`);
      lines.push(...textBlock(level + 1, 'left'));
      lines.push(`${pad}    Slider(value = ${Number(node.props.value ?? 50)}f, onValueChange = {}, valueRange = ${Number(node.props.min ?? 0)}f..${Number(node.props.max ?? 100)}f)`);
      lines.push(`${pad}}`);
      return lines;
    }
    case 'textField':
    case 'searchField':
    case 'dropdown':
    case 'datePicker':
    case 'timePicker': {
      lines.push(`${pad}${comment}`);
      lines.push(`${pad}OutlinedTextField(`);
      lines.push(`${pad}    value = "",`);
      lines.push(`${pad}    onValueChange = {},`);
      lines.push(`${pad}    modifier = ${modifier},`);
      lines.push(`${pad}    placeholder = { Text(${kstring(String(node.props.placeholder ?? node.text?.value ?? ''))}) },`);
      lines.push(`${pad}    shape = ${shapeExpr(node.style.radius)}`);
      lines.push(`${pad})`);
      return lines;
    }
    case 'image': {
      lines.push(`${pad}${comment}`);
      lines.push(`${pad}// Replace with your image loader (Coil / Glide) or painterResource for bundled assets.`);
      lines.push(`${pad}Box(modifier = ${modifier}) {`);
      lines.push(`${pad}    Icon(Icons.Default.Image, contentDescription = ${kstring(String(node.props.alt ?? 'Image'))}, modifier = Modifier.align(Alignment.Center), tint = Color.White.copy(alpha = 0.35f))`);
      lines.push(`${pad}}`);
      return lines;
    }
    case 'icon': {
      lines.push(`${pad}${comment}`);
      lines.push(`${pad}Icon(`);
      lines.push(`${pad}    imageVector = Icons.Default.Star, // ${node.icon?.name ?? 'star'}`);
      lines.push(`${pad}    contentDescription = null,`);
      lines.push(`${pad}    tint = ${colorExpr(node.icon?.color, ctx.tokens)},`);
      lines.push(`${pad}    modifier = ${modifier}`);
      lines.push(`${pad})`);
      return lines;
    }
    case 'progress': {
      lines.push(`${pad}${comment}`);
      lines.push(`${pad}LinearProgressIndicator(progress = { ${(Number(node.props.value ?? 50) / 100).toFixed(2)}f }, modifier = ${modifier})`);
      return lines;
    }
    case 'divider': {
      lines.push(`${pad}${comment}`);
      lines.push(`${pad}HorizontalDivider(modifier = ${modifier}, color = ${colorExpr(node.style.fill, ctx.tokens)})`);
      return lines;
    }
    case 'chart': {
      const series = optionList(node, 'series').map(Number);
      const values = Array.isArray(node.props.series) ? node.props.series.map(Number) : series;
      const max = Math.max(1, ...values);
      lines.push(`${pad}${comment}`);
      lines.push(`${pad}Column(modifier = ${modifier}) {`);
      if (node.text) lines.push(...textBlock(level + 1, 'left'));
      lines.push(`${pad}    Canvas(modifier = Modifier.fillMaxWidth().weight(1f)) {`);
      lines.push(`${pad}        val values = listOf(${values.join(', ')}).map { it / ${max}f }`);
      lines.push(`${pad}        val gap = 6.dp.toPx()`);
      lines.push(`${pad}        val barWidth = (size.width - gap * (values.size - 1)) / values.size`);
      lines.push(`${pad}        values.forEachIndexed { index, v ->`);
      lines.push(`${pad}            drawRoundRect(`);
      lines.push(`${pad}                color = ${colorExpr(String(node.props.color ?? '$primary'), ctx.tokens)},`);
      lines.push(`${pad}                topLeft = Offset(index * (barWidth + gap), size.height * (1f - v)),`);
      lines.push(`${pad}                size = Size(barWidth, size.height * v),`);
      lines.push(`${pad}                cornerRadius = CornerRadius(6f, 6f)`);
      lines.push(`${pad}            )`);
      lines.push(`${pad}        }`);
      lines.push(`${pad}    }`);
      lines.push(`${pad}}`);
      return lines;
    }
    case 'avatar': {
      lines.push(`${pad}${comment}`);
      lines.push(`${pad}Box(modifier = ${modifier}, contentAlignment = Alignment.Center) {`);
      lines.push(`${pad}    Text(${kstring(node.text?.value ?? 'NS')}, fontWeight = FontWeight.SemiBold, color = ${colorExpr(node.text?.color, ctx.tokens)})`);
      lines.push(`${pad}}`);
      return lines;
    }
    case 'tabs': {
      const items = optionList(node, 'items');
      const selected = String(node.props.selected ?? items[0] ?? '');
      lines.push(`${pad}${comment}`);
      lines.push(`${pad}Row(modifier = ${modifier}, verticalAlignment = Alignment.CenterVertically) {`);
      lines.push(`${pad}    listOf(${items.map(kstring).join(', ')}).forEach { item ->`);
      lines.push(`${pad}        Text(`);
      lines.push(`${pad}            text = item,`);
      lines.push(`${pad}            modifier = Modifier.weight(1f),`);
      lines.push(`${pad}            textAlign = TextAlign.Center,`);
      lines.push(`${pad}            color = if (item == ${kstring(selected)}) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant`);
      lines.push(`${pad}        )`);
      lines.push(`${pad}    }`);
      lines.push(`${pad}}`);
      return lines;
    }
    case 'bottomNav':
    case 'sideNav': {
      const items = optionList(node, 'items');
      lines.push(`${pad}${comment}`);
      const direction = node.type === 'bottomNav' ? 'Row' : 'Column';
      lines.push(`${pad}${direction}(modifier = ${modifier}, horizontalArrangement = Arrangement.SpaceEvenly, verticalArrangement = Arrangement.SpaceEvenly) {`);
      lines.push(`${pad}    listOf(${items.map(kstring).join(', ')}).forEach { item -> Text(item, fontSize = 11.sp) }`);
      lines.push(`${pad}}`);
      return lines;
    }
    default: {
      // container
      const mode = node.layout.mode;
      const children = node.children.flatMap((child) => composeNode(child, ctx, mode, level + 2));
      const pad4 = '    '.repeat(level + 1);
      const arrangement = mode === 'row' || mode === 'column'
        ? `,\n${pad4}    horizontalArrangement = Arrangement.spacedBy(${node.layout.gap}.dp),\n${pad4}    verticalArrangement = Arrangement.spacedBy(${node.layout.gap}.dp)`
        : '';
      lines.push(`${pad}${comment}`);
      if (mode === 'row') {
        lines.push(`${pad}Row(modifier = ${modifier}${arrangement}) {`);
      } else if (mode === 'column') {
        lines.push(`${pad}Column(modifier = ${modifier}${arrangement}) {`);
      } else {
        lines.push(`${pad}Box(modifier = ${modifier}) {`);
      }
      if (node.text && !node.children.length) {
        lines.push(`${pad}    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.CenterStart) {`);
        lines.push(...textBlock(level + 2, node.text.align));
        lines.push(`${pad}    }`);
      } else if (node.text) {
        lines.push(...textBlock(level + 1, node.text.align));
      }
      lines.push(...children);
      lines.push(`${pad}}`);
      return lines;
    }
  }
}

function screenFile(screen: Screen, doc: NovaDocument, ctx: KotlinCtx): GeneratedFile {
  const name = `${pascalCase(screen.name)}Screen`;
  const body = screen.nodes.flatMap((node) => composeNode(node, ctx, null, 2));
  const brush = screen.background.startsWith('linear-gradient')
    ? 'Brush.linearGradient(listOf(Color(0xFF0A0D13), Color(0xFF0D1420)))'
    : colorExpr(screen.background, doc.tokens);
  const content = `package ${ctx.packageName}.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.*
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import ${ctx.packageName}.ui.theme.NovaTheme

/**
 * Generated by Nova Studio from screen "${screen.name}".
 * Design size: ${screen.width} x ${screen.height} dp.
 */
@Composable
fun ${name}(onNavigate: (String) -> Unit = {}) {
    NovaTheme {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(${brush})
        ) {
${body.join('\n')}
        }
    }
}
`;
  return file(`src/main/java/${ctx.packageName.replace(/\./g, '/')}/ui/screens/${name}.kt`, content);
}

export const composeAdapter: FormatAdapter = {
  id: 'compose',
  label: 'Jetpack Compose',
  description: 'Kotlin + Compose source for every screen, plus a runnable Android project skeleton.',
  renderer: 'compatibility',
  supportsImport: false,
  supportsBidirectional: false,
  limitations: [
    'Compose output is generated Kotlin; the visual editor cannot parse existing Kotlin back into a document.',
    'Backdrop blur is approximated with translucent surfaces and borders (RenderEffect requires API 31+).',
    'Icons are emitted as Icons.Default placeholders; map them to your own icon set.',
    'Layout is baked at the design size unless you switch nodes to fill constraints.',
  ],
  generate(doc: NovaDocument, options: GenerateOptions = {}): GeneratedFile[] {
    const packageName = packageFor(doc, options.packageName);
    const screens = doc.screens.filter((s) => !options.screenIds || options.screenIds.includes(s.id));
    const ctx: KotlinCtx = { tokens: doc.tokens, imports: new Set(), packageName, screenIds: new Map(screens.map((s) => [s.id, pascalCase(s.name)])) };
    const files: GeneratedFile[] = screens.map((screen) => screenFile(screen, doc, ctx));
    const dir = `src/main/java/${packageName.replace(/\./g, '/')}`;
    files.push(file(`${dir}/MainActivity.kt`, `package ${packageName}

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import ${packageName}.ui.screens.${pascalCase(screens[0]?.name ?? 'Screen')}Screen
import ${packageName}.ui.theme.NovaTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            NovaTheme {
                Surface(modifier = Modifier.fillMaxSize()) {
                    ${pascalCase(screens[0]?.name ?? 'Screen')}Screen()
                }
            }
        }
    }
}
`));
    files.push(file(`${dir}/ui/theme/Color.kt`, `package ${packageName}.ui.theme

import androidx.compose.ui.graphics.Color

${Object.entries(doc.tokens.colors).map(([key, value]) => `val Nova${pascalCase(key)} = ${colorExpr(value, doc.tokens)}`).join('\n')}
`));
    files.push(file(`${dir}/ui/theme/Type.kt`, `package ${packageName}.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

val NovaTypography = Typography(
    displayLarge = TextStyle(fontFamily = FontFamily.Default, fontWeight = FontWeight.Bold, fontSize = ${doc.tokens.fontSizes.display ?? 44}.sp),
    headlineMedium = TextStyle(fontFamily = FontFamily.Default, fontWeight = FontWeight.SemiBold, fontSize = ${doc.tokens.fontSizes.xl ?? 24}.sp),
    titleMedium = TextStyle(fontFamily = FontFamily.Default, fontWeight = FontWeight.SemiBold, fontSize = ${doc.tokens.fontSizes.md ?? 15}.sp),
    bodyMedium = TextStyle(fontFamily = FontFamily.Default, fontWeight = FontWeight.Normal, fontSize = ${doc.tokens.fontSizes.md ?? 15}.sp),
    labelSmall = TextStyle(fontFamily = FontFamily.Default, fontWeight = FontWeight.Medium, fontSize = ${doc.tokens.fontSizes.xs ?? 11}.sp)
)
`));
    files.push(file(`${dir}/ui/theme/Theme.kt`, `package ${packageName}.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable

private val NovaColorScheme = darkColorScheme(
    primary = NovaPrimary,
    onPrimary = NovaOnPrimary,
    primaryContainer = NovaPrimaryContainer,
    onPrimaryContainer = NovaOnPrimaryContainer,
    surface = NovaSurface,
    onSurface = NovaOnSurface,
    surfaceVariant = NovaSurfaceContainerHigh,
    onSurfaceVariant = NovaOnSurfaceVariant,
    outline = NovaOutline,
    error = NovaError
)

@Composable
fun NovaTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = NovaColorScheme, typography = NovaTypography, content = content)
}
`));
    files.push(file('src/main/AndroidManifest.xml', `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application
        android:allowBackup="true"
        android:label="${doc.name.replace(/&/g, '&amp;').replace(/</g, '&lt;')}"
        android:supportsRtl="true"
        android:theme="@style/Theme.Nova">
        <activity android:name=".MainActivity" android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`));
    files.push(file('src/main/res/values/themes.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.Nova" parent="android:Theme.Material.NoActionBar">
        <item name="android:windowBackground">${doc.tokens.colors.surface}</item>
    </style>
</resources>
`));
    files.push(file('configuration/build.gradle.kts', `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "${packageName}"
    compileSdk = 35

    defaultConfig {
        applicationId = "${packageName}"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
    }

    buildFeatures { compose = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.09.03"))
    implementation("androidx.activity:activity-compose:1.9.2")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui-tooling-preview")
    debugImplementation("androidx.compose.ui:ui-tooling")
}
`));
    files.push(file('configuration/settings.gradle.kts', `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "${slugify(options.appName ?? doc.name)}"
include(":app")
`));
    files.push(file('configuration/gradle.properties', `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
`));
    return files;
  },
};
