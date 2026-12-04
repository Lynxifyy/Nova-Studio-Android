package studio.nova.app.ui

import androidx.compose.ui.graphics.Color

fun parseColor(value: String?, fallback: Color = Color(0xFF111722)): Color {
    if (value.isNullOrBlank()) return fallback
    return try {
        if (value.length == 9) {
            val alpha = value.substring(1, 3).toInt(16) / 255f
            val red = value.substring(3, 5).toInt(16)
            val green = value.substring(5, 7).toInt(16)
            val blue = value.substring(7, 9).toInt(16)
            Color(red, green, blue, (alpha * 255).toInt())
        } else {
            Color(android.graphics.Color.parseColor(value))
        }
    } catch (_: Exception) {
        fallback
    }
}

val ColorSwatches = listOf(
    "#4C8DFF", "#8B5CF6", "#22D3EE", "#34D399", "#F59E0B", "#FB7185",
    "#F2F6FF", "#8A97AD", "#263248", "#111722", "#080B11", "#00000000",
)
