package studio.nova.app.export

import kotlinx.serialization.json.Json
import studio.nova.app.model.NovaNode
import studio.nova.app.model.NovaProject
import studio.nova.app.model.Types
import java.util.Locale

object CodeGenerator {
    private val json = Json {
        prettyPrint = true
        encodeDefaults = true
    }

    fun json(project: NovaProject): String = json.encodeToString(NovaProject.serializer(), project)

    fun html(project: NovaProject): String {
        val screen = project.activeScreen()
        val nodes = screen.nodes.filterNot { it.hidden }.joinToString("\n") { node -> htmlNode(node) }
        return """
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(project.name)}</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #05070b; font-family: system-ui, -apple-system, Segoe UI, sans-serif; }
  .device { position: relative; width: ${screen.width}px; height: ${screen.height}px; overflow: hidden; background: ${screen.background}; border-radius: 28px; box-shadow: 0 0 0 2px #4c8dff, 0 30px 80px rgba(0,0,0,.6); }
  .node { position: absolute; display: flex; overflow: hidden; }
  .text { white-space: pre-wrap; }
</style>
</head>
<body>
  <div class="device">
$nodes
  </div>
</body>
</html>
""".trimIndent()
    }

    fun compose(project: NovaProject): String {
        val screen = project.activeScreen()
        val name = project.name.replace(Regex("[^A-Za-z0-9]"), "").ifBlank { "Nova" }
            .replaceFirstChar { it.uppercase() }
        val nodes = screen.nodes.filterNot { it.hidden }.joinToString("\n") { node -> composeNode(node) }
        return """
package com.nova.generated

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
fun ${name}Screen() {
    Box(
        Modifier
            .fillMaxSize()
            .background(Color(0xFF${screen.background.trimStart('#')}))
    ) {
$nodes
    }
}
""".trimIndent()
    }

    private fun htmlNode(node: NovaNode): String {
        val style = buildString {
            append("left:${node.x.toInt()}px;top:${node.y.toInt()}px;")
            append("width:${node.w.toInt()}px;height:${node.h.toInt()}px;")
            append("border-radius:${node.radius.toInt()}px;")
            if (node.glass) {
                append("background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.28);")
                append("backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);")
            } else if (node.gradientEnd != null) {
                append("background:linear-gradient(135deg,${node.fill},${node.gradientEnd});")
            } else {
                append("background:${node.fill};")
            }
            if (!node.stroke.isNullOrBlank() && node.strokeWidth > 0) {
                append("border:${node.strokeWidth.toInt()}px solid ${node.stroke};")
            }
            if (node.shadow) append("box-shadow:0 16px 40px rgba(0,0,0,.4);")
            if (node.opacity < 1f) append("opacity:${node.opacity};")
            if (node.blur > 0f) append("filter:blur(${node.blur}px);")
            if (!node.textColor.isBlank()) append("color:${node.textColor};")
            append("font-size:${node.fontSize}px;font-weight:${node.fontWeight};")
            append("align-items:center;")
            append(
                when (node.textAlign) {
                    "start" -> "justify-content:flex-start;text-align:left;"
                    "end" -> "justify-content:flex-end;text-align:right;"
                    else -> "justify-content:center;text-align:center;"
                },
            )
        }
        val label = when (node.type) {
            Types.TEXT, Types.BUTTON, Types.BADGE, Types.TOOLTIP -> node.text
            Types.IMAGE -> "Image"
            Types.CHART -> "Chart"
            Types.LIST -> node.options.split(",").joinToString(" · ") { it.trim() }
            else -> node.text
        }
        return """    <div class="node ${if (label.isNotBlank()) "text" else ""}" style="$style">${escape(label)}</div>"""
    }

    private fun composeNode(node: NovaNode): String {
        val shape = "RoundedCornerShape(${node.radius.toInt()}.dp)"
        val background = if (node.gradientEnd != null) {
            "Brush.linearGradient(listOf(Color(0xFF${node.fill.trimStart('#')}), Color(0xFF${node.gradientEnd.trimStart('#')})))"
        } else {
            "SolidColor(Color(0xFF${node.fill.trimStart('#')}))"
        }
        val modifier = "Modifier.offset(${node.x.toInt()}.dp, ${node.y.toInt()}.dp).size(${node.w.toInt()}.dp, ${node.h.toInt()}.dp).clip($shape).background($background)"
        return when (node.type) {
            Types.TEXT -> """        Text("${escapeKotlin(node.text)}", modifier = $modifier.padding(4.dp), color = Color(0xFF${node.textColor.trimStart('#')}), fontSize = ${node.fontSize.toInt()}.sp, fontWeight = FontWeight(${node.fontWeight}))"""
            Types.BUTTON -> """        Button(onClick = {}, modifier = Modifier.offset(${node.x.toInt()}.dp, ${node.y.toInt()}.dp).size(${node.w.toInt()}.dp, ${node.h.toInt()}.dp), shape = $shape) { Text("${escapeKotlin(node.text)}") }"""
            else -> """        Box(modifier = $modifier)"""
        }
    }

    private fun escape(value: String): String = value
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace("\"", "&quot;")

    private fun escapeKotlin(value: String): String = value
        .replace("\\", "\\\\")
        .replace("\"", "\\\"")
        .replace("\n", "\\n")
}
