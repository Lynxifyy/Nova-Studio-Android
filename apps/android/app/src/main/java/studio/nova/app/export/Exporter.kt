package studio.nova.app.export

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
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

data class ExportResult(val file: File, val entries: Int, val bytes: Long)

object Exporter {
    fun createZip(context: Context, project: NovaProject): ExportResult {
        val dir = File(context.cacheDir, "exports").apply { mkdirs() }
        val safeName = project.name.replace(Regex("[^A-Za-z0-9._-]+"), "_").ifBlank { "NovaProject" }
        val file = File(dir, "$safeName-${System.currentTimeMillis()}.zip")
        val entries = mutableListOf<String>()

        ZipOutputStream(BufferedOutputStream(FileOutputStream(file))).use { zip ->
            fun add(path: String, bytes: ByteArray) {
                zip.putNextEntry(ZipEntry(path))
                zip.write(bytes)
                zip.closeEntry()
                entries += path
            }

            val screen = project.activeScreen()
            add("project/project.json", CodeGenerator.json(project).toByteArray())
            add(
                "project/project_metadata.json",
                """
                {
                  "name": "${project.name.replace("\"", "\\\"")}",
                  "format": "native-android",
                  "screens": ${project.screens.size},
                  "device": "${project.device.name}",
                  "width": ${project.device.effectiveWidth},
                  "height": ${project.device.effectiveHeight},
                  "exportedAt": ${System.currentTimeMillis()}
                }
                """.trimIndent().toByteArray(),
            )
            add("code/screen.html", CodeGenerator.html(project).toByteArray())
            add("code/HomeScreen.kt", CodeGenerator.compose(project).toByteArray())
            add(
                "documentation/README.md",
                """
                # ${project.name}

                Exported by Nova Studio for Android.

                - Screens: ${project.screens.size}
                - Device: ${project.device.name} (${project.device.effectiveWidth} × ${project.device.effectiveHeight})
                - Components: ${screen.nodes.size}

                ## Contents

                - `project/project.json` — the canonical Nova UI document.
                - `code/screen.html` — standalone HTML/CSS preview.
                - `code/HomeScreen.kt` — generated Jetpack Compose source.
                - `preview/phone.png` and `preview/tablet.png` — rendered previews.
                - `NOVA_EXPORT_MANIFEST.json` — file list and metadata.

                Generated Compose source is a starting point and is not compiled by the Android app.
                """.trimIndent().toByteArray(),
            )
            add("assets/README.txt", "Place project assets here. The native app stores assets on-device.\n".toByteArray())
            add("preview/phone.png", renderPreview(project, screen, 393, 852))
            add("preview/tablet.png", renderPreview(project, screen, 800, 1280))
            val manifestEntries = entries + "NOVA_EXPORT_MANIFEST.json"
            add(
                "NOVA_EXPORT_MANIFEST.json",
                buildString {
                    append("{\n  \"generator\": \"Nova Studio for Android\",\n")
                    append("  \"format\": \"native-android\",\n")
                    append("  \"screens\": ${project.screens.size},\n")
                    append("  \"files\": [\n")
                    manifestEntries.forEachIndexed { index, entry ->
                        append("    \"$entry\"")
                        if (index < manifestEntries.size - 1) append(",")
                        append("\n")
                    }
                    append("  ]\n}\n")
                }.toByteArray(),
            )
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

    fun renderPreview(project: NovaProject, screen: NovaScreen, width: Int, height: Int): ByteArray {
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        canvas.drawColor(color(screen.background, Color.BLACK))
        val scaleX = width.toFloat() / screen.width
        val scaleY = height.toFloat() / screen.height
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)
        }

        screen.nodes.filterNot { it.hidden }.forEach { node ->
            val left = node.x * scaleX
            val top = node.y * scaleY
            val right = (node.x + node.w) * scaleX
            val bottom = (node.y + node.h) * scaleY
            paint.color = color(node.fill, Color.TRANSPARENT)
            if (node.glass) paint.color = Color.argb(26, 255, 255, 255)
            if (node.type == Types.IMAGE) paint.color = Color.rgb(30, 41, 59)
            canvas.drawRoundRect(
                RectF(left, top, right, bottom),
                node.radius * scaleX,
                node.radius * scaleY,
                paint,
            )
            if (!node.stroke.isNullOrBlank() && node.strokeWidth > 0) {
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

    private fun color(value: String?, fallback: Int): Int = try {
        if (value.isNullOrBlank()) fallback else Color.parseColor(value)
    } catch (_: Exception) {
        fallback
    }
}
