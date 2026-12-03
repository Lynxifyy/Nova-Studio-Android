import type { DesignTokens, GeneratedFile, NovaDocument, NovaNode, Screen } from '../types.js';
import type { FormatAdapter, GenerateOptions } from './base.js';
import { file, slugify } from './base.js';
import { resolveColor } from '../layout.js';

function imColor(input: string | undefined, tokens: DesignTokens, fallback = '#00000000'): string {
  const value = resolveColor(input ?? fallback, tokens).trim();
  let r = 0; let g = 0; let b = 0; let a = 255;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value);
  if (hex) {
    let raw = hex[1];
    if (raw.length === 3) raw = raw.split('').map((c) => c + c).join('');
    if (raw.length === 6) raw += 'ff';
    r = parseInt(raw.slice(0, 2), 16);
    g = parseInt(raw.slice(2, 4), 16);
    b = parseInt(raw.slice(4, 6), 16);
    a = parseInt(raw.slice(6, 8), 16);
  } else {
    const rgba = /rgba?\(([^)]+)\)/.exec(value);
    if (rgba) {
      const p = rgba[1].split(',').map((x) => parseFloat(x.trim()));
      r = p[0]; g = p[1]; b = p[2];
      a = Math.round((p.length > 3 ? p[3] : 1) * 255);
    }
  }
  return `IM_COL32(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Math.round(a)})`;
}

function cstring(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
}

function radius(node: NovaNode): number {
  return Array.isArray(node.style.radius) ? Math.max(...node.style.radius) : node.style.radius;
}

function drawNode(node: NovaNode, tokens: DesignTokens, level: number, ctx: { counter: number; screenName: string; lines: string[] }): void {
  if (node.hidden) return;
  const pad = '    '.repeat(level);
  const x = Math.round(node.frame.x);
  const y = Math.round(node.frame.y);
  const w = Math.round(node.frame.width);
  const h = Math.round(node.frame.height);
  const v = `v${ctx.counter++}`;
  const r = radius(node);
  const hasFill = node.style.fill !== 'transparent' || node.style.glass.enabled || node.style.gradient;
  if (hasFill && node.type !== 'group') {
    const fill = node.style.glass.enabled ? node.style.glass.tint : node.style.fill;
    const alpha = node.style.glass.enabled ? Math.round(node.style.glass.tintOpacity * 255) : 255;
    const color = imColor(fill, tokens).replace(/, (\d+)\)$/, (m, old) => `, ${node.style.glass.enabled ? alpha : old})`);
    ctx.lines.push(`${pad}dl->AddRectFilled(ImVec2(ox + ${x}, oy + ${y}), ImVec2(ox + ${x + w}, oy + ${y + h}), ${color}, ${r}.0f);`);
  }
  if (node.style.strokeWidth > 0 || node.style.glass.enabled) {
    const color = node.style.glass.enabled
      ? `IM_COL32(255, 255, 255, ${Math.round(node.style.glass.borderOpacity * 255)})`
      : imColor(node.style.stroke, tokens);
    ctx.lines.push(`${pad}dl->AddRect(ImVec2(ox + ${x}, oy + ${y}), ImVec2(ox + ${x + w}, oy + ${y + h}), ${color}, ${r}.0f, 0, ${Math.max(1, Math.round(node.style.strokeWidth))}.0f);`);
  }
  if (node.text?.value) {
    const t = node.text;
    const textColor = imColor(t.color, tokens);
    const fontSize = Math.round(t.fontSize);
    const tx = t.align === 'center' ? `ox + ${x} + ${Math.round(w / 2)} - ImGui::CalcTextSize(${cstring(t.value)}).x * 0.5f` : t.align === 'right' ? `ox + ${x + w - 8} - ImGui::CalcTextSize(${cstring(t.value)}).x` : `ox + ${x + 8}`;
    const ty = `oy + ${y} + ${Math.round(h / 2)} - ${Math.round(fontSize / 2)}`;
    ctx.lines.push(`${pad}dl->AddText(ImGui::GetFont(), ${fontSize}.0f, ImVec2(${tx}, ${ty}), ${textColor}, ${cstring(t.value)});`);
  }
  if (['button', 'fab', 'chip'].includes(node.type)) {
    ctx.lines.push(`${pad}ImGui::SetCursorScreenPos(ImVec2(ox + ${x}, oy + ${y}));`);
    ctx.lines.push(`${pad}if (ImGui::InvisibleButton("${ctx.screenName}_${v}", ImVec2(${w}, ${h}))) { novaNavigate(${cstring(node.id)}); }`);
  }
  for (const child of node.children) drawNode(child, tokens, level, ctx);
}

function screenFunction(screen: Screen, doc: NovaDocument): string {
  const name = screen.name.replace(/[^a-zA-Z0-9]/g, '');
  const ctx = { counter: 0, screenName: name, lines: [] as string[] };
  for (const node of screen.nodes) drawNode(node, doc.tokens, 1, ctx);
  return `void NovaDraw${name}(ImDrawList* dl, ImVec2 ox, ImVec2 oy) {
    // Screen: ${screen.name} (${screen.width} x ${screen.height})
${ctx.lines.join('\n')}
}
`;
}

export const imguiAdapter: FormatAdapter = {
  id: 'imgui',
  label: 'Dear ImGui',
  description: 'Immediate-mode C++ drawing code for every screen, with build files.',
  renderer: 'compatibility',
  supportsImport: false,
  supportsBidirectional: false,
  limitations: [
    'ImGui has no native text layout, backdrop blur or CSS-like effects: those are approximated with flat draws.',
    'Only simple click navigation is generated; text inputs and complex widgets need manual wiring.',
    'Charts and lists are drawn as static shapes.',
  ],
  generate(doc: NovaDocument, options: GenerateOptions = {}): GeneratedFile[] {
    const screens = doc.screens.filter((s) => !options.screenIds || options.screenIds.includes(s.id));
    const header = `#pragma once
#include "imgui.h"

// Generated by Nova Studio.
namespace nova {
void NovaDrawScreen(const char* screenName, ImDrawList* dl, ImVec2 origin);
}
`;
    const functions = screens.map((s) => screenFunction(s, doc)).join('\n');
    const dispatch = `#include "NovaScreens.h"
#include <cstring>
#include <cstdio>

namespace nova {

void NovaNavigate(const char* id) {
    // Hook navigation to your application state.
    std::printf("nova: navigate requested from %s\\n", id);
}

${functions}

void NovaDrawScreen(const char* screenName, ImDrawList* dl, ImVec2 origin) {
${screens.map((s) => `    if (std::strcmp(screenName, ${cstring(s.name)}) == 0) { NovaDraw${s.name.replace(/[^a-zA-Z0-9]/g, '')}(dl, origin.x, origin.y); return; }`).join('\n')}
}

} // namespace nova
`;
    return [
      file('include/NovaScreens.h', header),
      file('src/NovaScreens.cpp', dispatch),
      file('src/main.cpp', `#include "imgui.h"
#include "NovaScreens.h"

// Minimal host loop. Pair this with any ImGui backend (GLFW, SDL, Vulkan...).
void NovaRenderFrame(const char* currentScreen) {
    ImGui::SetNextWindowPos(ImVec2(0, 0));
    ImGui::SetNextWindowSize(ImGui::GetIO().DisplaySize);
    ImGui::Begin("Nova Preview", nullptr, ImGuiWindowFlags_NoTitleBar | ImGuiWindowFlags_NoResize | ImGuiWindowFlags_NoMove | ImGuiWindowFlags_NoScrollbar);
    ImDrawList* dl = ImGui::GetWindowDrawList();
    ImVec2 origin = ImGui::GetCursorScreenPos();
    nova::NovaDrawScreen(currentScreen, dl, origin);
    ImGui::Dummy(ImGui::GetIO().DisplaySize);
    ImGui::End();
}

int main() {
    // Use an official ImGui example backend to create a window + ImGui context,
    // then call NovaRenderFrame("${screens[0]?.name ?? 'Screen'}") each frame.
    return 0;
}
`),
      file('CMakeLists.txt', `cmake_minimum_required(VERSION 3.16)
project(nova_imgui_export LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

include(FetchContent)
FetchContent_Declare(
  imgui
  GIT_REPOSITORY https://github.com/ocornut/imgui.git
  GIT_TAG v1.90.9
)
FetchContent_MakeAvailable(imgui)

add_library(nova_screens STATIC src/NovaScreens.cpp)
target_include_directories(nova_screens PUBLIC include \${imgui_SOURCE_DIR})
target_link_libraries(nova_screens PUBLIC imgui)

add_executable(nova_demo src/main.cpp)
target_link_libraries(nova_demo PRIVATE nova_screens)
`),
      file('configuration/README.md', `# Dear ImGui export

1. Add your platform backend (for example \`imgui/backends/imgui_impl_glfw.cpp\`).
2. Call \`nova::NovaDrawScreen("<screen name>", ImGui::GetWindowDrawList(), origin)\` inside a window.
3. Build with CMake: \`cmake -B build && cmake --build build\`.

Screens exported: ${screens.map((s) => s.name).join(', ')}.
`),
    ];
  },
};
