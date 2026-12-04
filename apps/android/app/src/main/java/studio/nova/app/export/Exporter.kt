package studio.nova.app.export

import android.content.Context
import android.graphics.BitmapFactory
import android.graphics.Path
import android.net.Uri
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import androidx.core.content.FileProvider
import studio.nova.app.model.NovaNode
import studio.nova.app.model.NovaProject
import studio.nova.app.model.NovaScreen
import studio.nova.app.model.Types
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileOutputStream
import java.util.Locale
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

data class ExportOptions(
    val includePreviews: Boolean = true,
    val includeAssets: Boolean = true,
    val includeDocumentation: Boolean = true,
)

data class ExportResult(val file: File, val entries: Int, val bytes: Long)

object Exporter {
    fun createZip(context: Context, project: NovaProject, options: ExportOptions = ExportOptions()): ExportResult {
        val dir = File(context.cacheDir, "exports").apply { mkdirs() }
        val safeName = project.name.replace(Regex("[^A-Za-z0-9._-]+"), "_").ifBlank { "NovaProject" }
        val file = File(dir, "$safeName-${System.currentTimeMillis()}.zip")
        val entries = mutableListOf<Pair<String, Int>>()
        val previewErrors = mutableListOf<String>()
        val active = project.activeScreen()

        ZipOutputStream(BufferedOutputStream(FileOutputStream(file))).use { zip ->
            fun add(path: String, bytes: ByteArray) {
                zip.putNextEntry(ZipEntry(path))
                zip.write(bytes)
                zip.closeEntry()
                entries += path to bytes.size
            }
            fun addText(path: String, text: String) = add(path, text.toByteArray())

            val document = CodeGenerator.json(project)
            addText("project/project.json", document)
            addText("project/ui_document.json", document)
            addText(
                "project/design_tokens.json",
                """
                {
                  "colors": {
                    "background": "${active.background}",
                    "surface": "${active.nodes.firstOrNull()?.fill ?: "#111722"}",
                    "primary": "#4C8DFF",
                    "onSurface": "#F2F6FF"
                  },
                  "typography": { "baseSize": 15, "weights": [400, 500, 600, 700] },
                  "spacing": { "unit": 8 }
                }
                """.trimIndent(),
            )
            addText(
                "project/component_registry.json",
                """
                {
                  "components": [
                ${active.nodes.map { "    \"${it.type}\"" }.distinct().joinToString(",\n")}
                  ]
                }
                """.trimIndent(),
            )
            addText(
                "project/project_metadata.json",
                """
                {
                  "name": "${jsonEscape(project.name)}",
                  "format": "native-android",
                  "screens": ${project.screens.size},
                  "activeScreen": "${jsonEscape(active.name)}",
                  "device": "${jsonEscape(project.device.name)}",
                  "width": ${project.device.effectiveWidth},
                  "height": ${project.device.effectiveHeight},
                  "createdAt": ${project.createdAt},
                  "updatedAt": ${project.updatedAt},
                  "exportedAt": ${System.currentTimeMillis()}
                }
                """.trimIndent(),
            )
            addText("code/screen.html", CodeGenerator.html(project))
            addText("code/HomeScreen.kt", CodeGenerator.compose(project))
            addText(
                "code/README.md",
                """
                # ${project.name} — generated code

                - `screen.html` — standalone HTML/CSS rendering of the active screen.
                - `HomeScreen.kt` — generated Jetpack Compose source for the active screen.
                - `project/ui_document.json` — canonical document for re-import.

                The Compose output is a starting point. The native Android editor renders the
                canonical document directly; it does not parse generated Kotlin back into nodes.
                """.trimIndent(),
            )
            if (options.includeDocumentation) {
                addText(
                    "documentation/README.md",
                    """
                    # ${project.name}

                    Exported by Nova Studio for Android.

                    - Screens: ${project.screens.size}
                    - Device: ${project.device.name} (${project.device.effectiveWidth} × ${project.device.effectiveHeight})
                    - Components on active screen: ${active.nodes.size}

                    ## Contents

                    - `project/` — canonical UI document, tokens, registry and metadata.
                    - `code/` — HTML and Jetpack Compose source for the active screen.
                    - `preview/` — rendered PNG previews with a manifest.
                    - `assets/` — project asset staging area.
                    - `NOVA_EXPORT_MANIFEST.json` — file list, sizes and preview status.
                    """.trimIndent(),
                )
                addText(
                    "documentation/project_overview.md",
                    """
                    # Project overview

                    ${project.name} is a ${project.screens.size}-screen NOVA project targeting
                    ${project.device.name} (${project.device.effectiveWidth} × ${project.device.effectiveHeight} dp).

                    ${project.description.ifBlank { "No description was provided." }}

                    ## Screens

                    ${project.screens.joinToString("\n") { "- ${it.name} — ${it.nodes.size} components (${it.width} × ${it.height})" }}
                    """.trimIndent(),
                )
                addText(
                    "documentation/component_reference.md",
                    """
                    # Component reference

                    ${active.nodes.sortedBy { it.name }.joinToString("\n\n") {
                        "- **${it.name}** (`${it.type}`) at (${it.x.toInt()}, ${it.y.toInt()}), ${it.w.toInt()} × ${it.h.toInt()} dp" +
                            (if (it.text.isNotBlank()) " — text: \"${it.text.replace("\n", " ")}\"" else "")
                    }.ifBlank { "This screen has no components." }}
                    """.trimIndent(),
                )
                addText(
                    "documentation/export_information.md",
                    """
                    # Export information

                    Generated by Nova Studio for Android at ${System.currentTimeMillis()}.

                    - Format: native Android document
                    - Renderer: Android Canvas preview renderer
                    - Compose source: generated for the active screen only
                    - Preview images: rendered from the canonical document at export time
                    - Unsupported: arbitrary user-authored Kotlin is not parsed back into the document.
                    - Images: original files are copied into `assets/images/`; generated HTML/Compose
                      output does not embed on-device content URIs.
                    """.trimIndent(),
                )
            }
            if (options.includeAssets) {
                var assetIndex = 0
                project.screens.forEach { screen ->
                    screen.nodes.filter { !it.imageUri.isNullOrBlank() }.forEach { node ->
                        runCatching {
                            val uri = Uri.parse(node.imageUri)
                            val type = context.contentResolver.getType(uri).orEmpty()
                            val extension = when {
                                type.contains("jpeg") -> "jpg"
                                type.contains("webp") -> "webp"
                                type.contains("gif") -> "gif"
                                type.contains("svg") -> "svg"
                                else -> "png"
                            }
                            val name = node.name.lowercase(Locale.US)
                                .replace(Regex("[^a-z0-9]+"), "_").trim('_').ifBlank { "image" }
                            val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                            if (bytes != null && bytes.isNotEmpty()) {
                                assetIndex += 1
                                add("assets/images/${name}_${assetIndex}.$extension", bytes)
                            }
                        }.onFailure { previewErrors += "asset ${node.name}: ${it.message ?: "could not read"}" }
                    }
                }
                addText("assets/README.txt", "Original images used by the project are copied to assets/images/.\n")
            }

            if (options.includePreviews) {
                project.screens.forEachIndexed { index, screen ->
                    val slug = screen.name.lowercase(Locale.US).replace(Regex("[^a-z0-9]+"), "_").trim('_').ifBlank { "screen" }
                    val stem = "screen_${(index + 1).toString().padStart(2, '0')}_$slug"
                    val targets = listOf(
                        "preview/phone/$stem.png" to (393 to 852),
                        "preview/tablet/$stem.png" to (800 to 1280),
                    )
                    targets.forEach { (path, size) ->
                        runCatching { renderPreview(project, screen, size.first, size.second, context) }
                            .onSuccess { add(path, it) }
                            .onFailure { previewErrors += "$path: ${it.message ?: "render failed"}" }
                    }
                }
            }
            addText(
                "preview/preview_manifest.json",
                """
                {
                  "renderer": "Android Canvas preview renderer",
                  "generatedAt": ${System.currentTimeMillis()},
                  "images": [
                ${entries.filter { it.first.startsWith("preview/") && it.first.endsWith(".png") }
                    .joinToString(",\n") { """    { "path": "${it.first}", "bytes": ${it.second} }""" }}
                  ],
                  "errors": [${previewErrors.joinToString(", ") { "\"${jsonEscape(it)}\"" }}]
                }
                """.trimIndent(),
            )
            val manifestPath = "NOVA_EXPORT_MANIFEST.json"
            val manifest = buildString {
                append("{\n  \"generator\": \"Nova Studio for Android\",\n")
                append("  \"format\": \"native-android\",\n")
                append("  \"project\": \"${jsonEscape(project.name)}\",\n")
                append("  \"screens\": ${project.screens.size},\n")
                append("  \"previewErrors\": ${previewErrors.size},\n")
                append("  \"files\": [\n")
                (entries + (manifestPath to 0)).forEachIndexed { index, (path, bytes) ->
                    append("    { \"path\": \"${jsonEscape(path)}\", \"bytes\": $bytes }")
                    if (index < entries.size) append(",")
                    append("\n")
                }
                append("  ]\n}\n")
            }
            addText(manifestPath, manifest)
        }
        return ExportResult(file, entries.size, file.length())
    }

    fun share(context: Context, project: NovaProject) {
        shareResult(context, project, createZip(context, project))
    }

    fun shareResult(context: Context, project: NovaProject, result: ExportResult) {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.files", result.file)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "application/zip"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, "${project.name} — Nova Studio export")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(intent, "Export Nova Studio project"))
    }

    fun renderPreview(project: NovaProject, screen: NovaScreen, width: Int, height: Int, context: Context? = null): ByteArray {
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        val background = gradientColors(screen.background)
        if (background != null) {
            paint.shader = LinearGradient(0f, 0f, width.toFloat(), height.toFloat(), background, null, Shader.TileMode.CLAMP)
            canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), paint)
            paint.shader = null
        } else {
            canvas.drawColor(color(screen.background, Color.BLACK))
        }
        val scaleX = width.toFloat() / screen.width
        val scaleY = height.toFloat() / screen.height
        val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)
        }

        screen.nodes.filterNot { it.hidden }.forEach { node ->
            val left = node.x * scaleX
            val top = node.y * scaleY
            val right = (node.x + node.w) * scaleX
            val bottom = (node.y + node.h) * scaleY
            val gradient = if (node.gradientEnd != null) {
                intArrayOf(color(node.fill, Color.TRANSPARENT), color(node.gradientEnd, Color.TRANSPARENT))
            } else {
                null
            }
            if (gradient != null) {
                paint.shader = LinearGradient(left, top, right, bottom, gradient, null, Shader.TileMode.CLAMP)
            } else {
                paint.shader = null
                paint.color = color(node.fill, Color.TRANSPARENT)
            }
            if (node.glass) {
                paint.shader = null
                paint.color = Color.argb(26, 255, 255, 255)
            }
            if (node.type == Types.IMAGE) {
                paint.shader = null
                paint.color = Color.rgb(30, 41, 59)
            }
            canvas.drawRoundRect(
                RectF(left, top, right, bottom),
                node.radius * scaleX,
                node.radius * scaleY,
                paint,
            )
            if (context != null && !node.imageUri.isNullOrBlank() &&
                (node.type == Types.IMAGE || node.type == Types.MEDIA || node.type == Types.AVATAR)
            ) {
                runCatching {
                    context.contentResolver.openInputStream(Uri.parse(node.imageUri))?.use { stream ->
                        val bitmap = BitmapFactory.decodeStream(stream)
                        if (bitmap != null) {
                            val save = canvas.save()
                            val clip = Path().apply {
                                addRoundRect(
                                    RectF(left, top, right, bottom),
                                    node.radius * scaleX,
                                    node.radius * scaleY,
                                    Path.Direction.CW,
                                )
                            }
                            canvas.clipPath(clip)
                            val dest = if (node.imageFit == "contain") {
                                val ratio = minOf(
                                    (right - left) / bitmap.width,
                                    (bottom - top) / bitmap.height,
                                )
                                val w = bitmap.width * ratio
                                val h = bitmap.height * ratio
                                RectF(
                                    left + (right - left - w) / 2f,
                                    top + (bottom - top - h) / 2f,
                                    left + (right - left + w) / 2f,
                                    top + (bottom - top + h) / 2f,
                                )
                            } else {
                                RectF(left, top, right, bottom)
                            }
                            canvas.drawBitmap(bitmap, null, dest, paint)
                            canvas.restoreToCount(save)
                            bitmap.recycle()
                        }
                    }
                }
            }
            if (!node.stroke.isNullOrBlank() && node.strokeWidth > 0) {
                paint.shader = null
                paint.style = Paint.Style.STROKE
                paint.strokeWidth = node.strokeWidth * scaleX
                paint.color = color(node.stroke, Color.GRAY)
                canvas.drawRoundRect(RectF(left, top, right, bottom), node.radius * scaleX, node.radius * scaleY, paint)
                paint.style = Paint.Style.FILL
            }
            if (node.text.isNotBlank()) {
                textPaint.color = color(node.textColor, Color.WHITE)
                textPaint.textSize = node.fontSize * scaleY
                textPaint.typeface = Typeface.create(Typeface.DEFAULT, if (node.fontWeight >= 600) Typeface.BOLD else Typeface.NORMAL)
                val baseline = top + (bottom - top) / 2f - (textPaint.descent() + textPaint.ascent()) / 2f
                canvas.drawText(node.text.lineSequence().first(), left + 12f * scaleX, baseline, textPaint)
            }
            if (node.type == Types.CHART) {
                paint.color = color(node.fill, Color.rgb(76, 141, 255))
                val bars = 7
                val barWidth = (right - left) / (bars * 2f)
                repeat(bars) { index ->
                    val barHeight = (bottom - top) * (0.2f + ((index * 37) % 60) / 100f)
                    canvas.drawRect(
                        left + barWidth * (index * 2 + 1),
                        bottom - barHeight,
                        left + barWidth * (index * 2 + 1) + barWidth,
                        bottom,
                        paint,
                    )
                }
            }
        }

        val output = java.io.ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, output)
        bitmap.recycle()
        return output.toByteArray()
    }

    private fun gradientColors(value: String): IntArray? {
        if (!value.contains("gradient", ignoreCase = true)) return null
        val colors = Regex("#[0-9a-fA-F]{3,8}").findAll(value).map { color(it.value, Color.BLACK) }.toList()
        return if (colors.size >= 2) colors.toIntArray() else null
    }

    private fun jsonEscape(value: String): String = value
        .replace("\\", "\\\\")
        .replace("\"", "\\\"")
        .replace("\n", "\\n")

    private fun color(value: String?, fallback: Int): Int = try {
        if (value.isNullOrBlank()) fallback else Color.parseColor(value)
    } catch (_: Exception) {
        fallback
    }
}
