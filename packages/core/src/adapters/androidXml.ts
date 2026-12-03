import type { DesignTokens, GeneratedFile, NovaDocument, NovaNode, Screen } from '../types.js';
import type { FormatAdapter, GenerateOptions } from './base.js';
import { file, packageFor, slugify } from './base.js';
import { resolveColor } from '../layout.js';

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function androidColor(input: string | undefined, tokens: DesignTokens): string {
  const value = resolveColor(input ?? '#00000000', tokens).trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value);
  if (hex) {
    let raw = hex[1];
    if (raw.length === 3) raw = raw.split('').map((c) => c + c).join('');
    if (raw.length === 6) return `#FF${raw.toUpperCase()}`;
    const rr = raw.slice(0, 2);
    const gg = raw.slice(2, 4);
    const bb = raw.slice(4, 6);
    const aa = raw.slice(6, 8);
    return `#${aa}${rr}${gg}${bb}`.toUpperCase();
  }
  const rgba = /rgba?\(([^)]+)\)/.exec(value);
  if (rgba) {
    const p = rgba[1].split(',').map((x) => parseFloat(x.trim()));
    const a = Math.round((p.length > 3 ? p[3] : 1) * 255).toString(16).padStart(2, '0');
    const hexPart = [p[0], p[1], p[2]].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
    return `#${a}${hexPart}`.toUpperCase();
  }
  return '#FF1C1F26';
}

function radiusValue(node: NovaNode): number {
  if (Array.isArray(node.style.radius)) return Math.max(...node.style.radius);
  return node.style.radius;
}

function drawableFor(node: NovaNode, tokens: DesignTokens): string | null {
  if (node.type === 'group') return null;
  const gradient = node.style.gradient;
  const hasFill = node.style.fill !== 'transparent' || node.style.glass.enabled;
  const hasStroke = node.style.strokeWidth > 0;
  if (!hasFill && !hasStroke && !gradient) return null;
  const lines: string[] = ['<?xml version="1.0" encoding="utf-8"?>', '<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">'];
  const radius = radiusValue(node);
  if (radius > 0) lines.push(`    <corners android:radius="${radius}dp" />`);
  if (gradient) {
    lines.push('    <gradient');
    if (gradient.type === 'radial') {
      lines.push('        android:type="radial"');
      lines.push('        android:gradientRadius="180dp"');
    } else {
      lines.push(`        android:angle="${Math.round(gradient.angle)}"`);
    }
    lines.push(`        android:startColor="${androidColor(gradient.stops[0]?.color, tokens)}"`);
    lines.push(`        android:endColor="${androidColor(gradient.stops[gradient.stops.length - 1]?.color, tokens)}" />`);
  } else if (hasFill) {
    const fill = node.style.glass.enabled ? node.style.glass.tint : node.style.fill;
    lines.push(`    <solid android:color="${androidColor(fill, tokens)}" />`);
  }
  if (hasStroke) {
    lines.push(`    <stroke android:width="${node.style.strokeWidth}dp" android:color="${androidColor(node.style.stroke, tokens)}" />`);
  }
  if (node.style.shadows.length) {
    const shadow = node.style.shadows.find((s) => !s.inset);
    if (shadow) lines.push(`    <padding android:bottom="${Math.round(shadow.y + shadow.blur / 2)}dp" android:top="0dp" />`);
  }
  lines.push('</shape>');
  return lines.join('\n');
}

function idFor(node: NovaNode): string {
  return node.id.replace(/[^a-zA-Z0-9_]/g, '_');
}

function dimension(node: NovaNode, axis: 'width' | 'height'): string {
  const value = axis === 'width' ? node.frame.width : node.frame.height;
  return `${Math.round(value)}dp`;
}

function layoutAttrs(node: NovaNode, parentMode: string | null): string {
  const attrs: string[] = [];
  const width = node.constraints.horizontal === 'leftRight' ? 'match_parent' : dimension(node, 'width');
  const height = node.constraints.vertical === 'topBottom' ? 'match_parent' : dimension(node, 'height');
  attrs.push(`android:layout_width="${width}"`);
  attrs.push(`android:layout_height="${height}"`);
  if (parentMode === 'row' || parentMode === 'column') {
    attrs.push(`android:layout_marginEnd="${Math.round(node.layout.gap)}dp"`);
  } else {
    if (node.frame.x !== 0) attrs.push(`android:layout_marginStart="${Math.round(node.frame.x)}dp"`);
    if (node.frame.y !== 0) attrs.push(`android:layout_marginTop="${Math.round(node.frame.y)}dp"`);
  }
  return attrs.join('\n        ');
}

function textAttrs(node: NovaNode, tokens: DesignTokens): string {
  if (!node.text) return '';
  const t = node.text;
  const attrs = [
    `android:text="${xmlEscape(t.value)}"`,
    `android:textColor="${androidColor(t.color, tokens)}"`,
    `android:textSize="${t.fontSize}sp"`,
    `android:letterSpacing="${t.letterSpacing / Math.max(1, t.fontSize)}"`,
    `android:gravity="${t.align === 'center' ? 'center' : t.align === 'right' ? 'end|center_vertical' : 'start|center_vertical'}"`,
  ];
  if (t.fontWeight >= 600) attrs.push('android:textStyle="bold"');
  if (t.transform === 'uppercase') attrs.push('android:textAllCaps="true"');
  return attrs.join('\n        ');
}

function androidNode(node: NovaNode, tokens: DesignTokens, parentMode: string | null, level: number, drawables: Map<string, string>): string[] {
  if (node.hidden) return [];
  const pad = '    '.repeat(level);
  const id = idFor(node);
  const bg = drawableFor(node, tokens);
  if (bg) drawables.set(`bg_${id}`, bg);
  const bgAttr = bg ? `\n        android:background="@drawable/bg_${id}"` : '';
  const base = layoutAttrs(node, parentMode);
  const text = textAttrs(node, tokens);
  const lines: string[] = [];
  const wrap = (tag: string, extra: string[], children?: string[]) => {
    lines.push(`${pad}<${tag}`);
    lines.push(`${pad}        android:id="@+id/${id}"`);
    lines.push(`${pad}        ${base}${bgAttr}${extra.length ? `\n        ${extra.join('\n        ')}` : ''}${text ? `\n        ${text}` : ''}>`);
    if (children) {
      lines.push(...children);
      lines.push(`${pad}</${tag}>`);
    } else {
      lines[lines.length - 1] = lines[lines.length - 1].replace('>', ' />');
    }
  };
  const children = () => node.children.flatMap((c) => androidNode(c, tokens, node.layout.mode, level + 1, drawables));

  switch (node.type) {
    case 'text':
      wrap('TextView', []);
      break;
    case 'button':
    case 'fab':
    case 'chip':
      wrap('Button', [
        `android:minHeight="0dp"`,
        `android:minWidth="0dp"`,
        `android:paddingStart="12dp"`,
        `android:paddingEnd="12dp"`,
        `android:textAllCaps="false"`,
      ]);
      break;
    case 'image':
      wrap('ImageView', [`android:scaleType="centerCrop"`, `android:contentDescription="${xmlEscape(String(node.props.alt ?? 'Image'))}"`]);
      break;
    case 'icon':
      wrap('ImageView', [`android:contentDescription="@null"`]);
      break;
    case 'switch':
      wrap('androidx.appcompat.widget.SwitchCompat', [`android:checked="${node.props.checked !== false}"`], children());
      break;
    case 'checkbox':
      wrap('CheckBox', [`android:checked="${node.props.checked !== false}"`], children());
      break;
    case 'radio':
      wrap('RadioButton', [`android:checked="${node.props.checked === true}"`], children());
      break;
    case 'slider':
      wrap('SeekBar', [`android:max="${Number(node.props.max ?? 100)}"`, `android:progress="${Number(node.props.value ?? 50)}"`]);
      break;
    case 'progress':
      wrap('ProgressBar', [`android:max="100"`, `android:progress="${Number(node.props.value ?? 50)}"`]);
      break;
    case 'textField':
    case 'searchField':
    case 'dropdown':
    case 'datePicker':
    case 'timePicker':
      wrap('EditText', [`android:hint="${xmlEscape(String(node.props.placeholder ?? node.text?.value ?? ''))}"`, `android:inputType="text"`]);
      break;
    case 'divider':
      wrap('View', []);
      break;
    case 'tabs':
    case 'bottomNav':
    case 'sideNav':
    case 'list':
    case 'grid':
    case 'chart':
    case 'carousel':
    case 'accordion':
    case 'breadcrumbs':
    case 'avatar':
    case 'badge':
      wrap('TextView', [`android:text="${xmlEscape(String(node.props.title ?? node.text?.value ?? node.name))}"`]);
      break;
    default: {
      const mode = node.layout.mode;
      const orientation = mode === 'row' ? 'horizontal' : 'vertical';
      const extra = mode === 'absolute'
        ? []
        : [`android:orientation="${orientation}"`, `android:gravity="top|start"`, `android:paddingStart="${node.layout.padding.left}dp"`, `android:paddingEnd="${node.layout.padding.right}dp"`, `android:paddingTop="${node.layout.padding.top}dp"`, `android:paddingBottom="${node.layout.padding.bottom}dp"`];
      wrap('FrameLayout', extra, children());
      break;
    }
  }
  return lines;
}

function screenXml(screen: Screen, tokens: DesignTokens, drawables: Map<string, string>): string {
  const nodes = screen.nodes.flatMap((n) => androidNode(n, tokens, null, 2, drawables));
  const bg = screen.background.startsWith('linear-gradient') ? '#FF0B0D11' : androidColor(screen.background, tokens);
  return `<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="${bg}"
    tools:context=".MainActivity">

${nodes.join('\n')}
</FrameLayout>
`;
}

export const androidXmlAdapter: FormatAdapter = {
  id: 'androidXml',
  label: 'Android XML layouts',
  description: 'Classic View-based Android layouts with generated drawables and resource files.',
  renderer: 'compatibility',
  supportsImport: false,
  supportsBidirectional: false,
  limitations: [
    'Advanced components (charts, carousels, lists) are emitted as placeholder TextViews.',
    'Glassmorphism is approximated with translucent drawable fills.',
    'Layout positions are absolute margins, matching the design size.',
    'This is a resource-level export; wire it into your own Activity or Fragment.',
  ],
  generate(doc: NovaDocument, options: GenerateOptions = {}): GeneratedFile[] {
    const screens = doc.screens.filter((s) => !options.screenIds || options.screenIds.includes(s.id));
    const files: GeneratedFile[] = [];
    const drawables = new Map<string, string>();
    for (const screen of screens) {
      files.push(file(`src/main/res/layout/${slugify(screen.name).replace(/-/g, '_')}.xml`, screenXml(screen, doc.tokens, drawables)));
    }
    for (const [name, content] of drawables) {
      files.push(file(`src/main/res/drawable/${name}.xml`, content));
    }
    files.push(file('src/main/res/values/colors.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
${Object.entries(doc.tokens.colors).map(([key, value]) => `    <color name="nova_${key.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)}">${androidColor(value, doc.tokens)}</color>`).join('\n')}
</resources>
`));
    files.push(file('src/main/res/values/strings.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${xmlEscape(doc.name)}</string>
${screens.map((s) => `    <string name="screen_${slugify(s.name).replace(/-/g, '_')}">${xmlEscape(s.name)}</string>`).join('\n')}
</resources>
`));
    files.push(file('src/main/res/values/themes.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.Nova" parent="Theme.AppCompat.NoActionBar">
        <item name="android:windowBackground">@color/nova_surface</item>
        <item name="colorPrimary">@color/nova_primary</item>
        <item name="colorOnPrimary">@color/nova_on_primary</item>
    </style>
</resources>
`));
    const pkg = packageFor(doc, options.packageName);
    files.push(file('src/main/AndroidManifest.xml', `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:label="@string/app_name" android:theme="@style/Theme.Nova" android:supportsRtl="true">
        <activity android:name=".MainActivity" android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`));
    files.push(file('configuration/build.gradle.kts', `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "${pkg}"
    compileSdk = 35
    defaultConfig {
        applicationId = "${pkg}"
        minSdk = 24
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
    }
}

dependencies {
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
}
`));
    return files;
  },
};
