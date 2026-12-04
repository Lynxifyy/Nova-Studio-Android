package studio.nova.app.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

val NovaBlue = Color(0xFF4C8DFF)
val NovaViolet = Color(0xFF8B5CF6)
val NovaBackground = Color(0xFF080B11)
val NovaSurface = Color(0xFF0D1118)
val NovaSurfaceVariant = Color(0xFF121924)
val NovaSurfaceHigh = Color(0xFF161F2D)
val NovaSurfaceHighest = Color(0xFF1B2637)
val NovaOutline = Color(0xFF263248)
val NovaText = Color(0xFFF2F6FF)
val NovaMuted = Color(0xFF8A97AD)

private val DarkScheme = darkColorScheme(
    primary = NovaBlue,
    onPrimary = Color.White,
    primaryContainer = Color(0xFF1E3A8A),
    onPrimaryContainer = Color(0xFFDCE7FF),
    secondary = NovaViolet,
    onSecondary = Color.White,
    secondaryContainer = Color(0xFF312E81),
    onSecondaryContainer = Color(0xFFE7E2FF),
    tertiary = Color(0xFF22D3EE),
    background = NovaBackground,
    onBackground = NovaText,
    surface = NovaSurface,
    onSurface = NovaText,
    surfaceVariant = NovaSurfaceVariant,
    onSurfaceVariant = Color(0xFFB8C4D8),
    surfaceContainerLowest = Color(0xFF070A0F),
    surfaceContainerLow = Color(0xFF0B0F16),
    surfaceContainer = NovaSurface,
    surfaceContainerHigh = NovaSurfaceHigh,
    surfaceContainerHighest = NovaSurfaceHighest,
    surfaceTint = NovaBlue,
    outline = NovaOutline,
    outlineVariant = Color(0xFF1B2433),
    error = Color(0xFFFF7A90),
    onError = Color(0xFF2A0910),
)

private val LightScheme = lightColorScheme(
    primary = Color(0xFF2F6BFF),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFDCE7FF),
    onPrimaryContainer = Color(0xFF001A44),
    secondary = Color(0xFF6D3BDB),
    onSecondary = Color.White,
    background = Color(0xFFF7F9FE),
    onBackground = Color(0xFF111722),
    surface = Color.White,
    onSurface = Color(0xFF111722),
    surfaceVariant = Color(0xFFEEF2FA),
    onSurfaceVariant = Color(0xFF4B576B),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFFF7F9FE),
    surfaceContainer = Color(0xFFF1F4FB),
    surfaceContainerHigh = Color(0xFFE9EEF8),
    surfaceContainerHighest = Color(0xFFE1E8F5),
    surfaceTint = Color(0xFF2F6BFF),
    outline = Color(0xFFD6DEEA),
    error = Color(0xFFB3261E),
)

private val NovaTypography = Typography(
    displaySmall = TextStyle(
        fontFamily = FontFamily.Default,
        fontWeight = FontWeight.Bold,
        fontSize = 34.sp,
        lineHeight = 40.sp,
        letterSpacing = (-0.5).sp,
    ),
    headlineMedium = TextStyle(
        fontFamily = FontFamily.Default,
        fontWeight = FontWeight.Bold,
        fontSize = 26.sp,
        lineHeight = 32.sp,
        letterSpacing = (-0.3).sp,
    ),
    titleLarge = TextStyle(
        fontFamily = FontFamily.Default,
        fontWeight = FontWeight.SemiBold,
        fontSize = 20.sp,
        lineHeight = 26.sp,
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.Default,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 22.sp,
    ),
    bodyLarge = TextStyle(
        fontFamily = FontFamily.Default,
        fontWeight = FontWeight.Normal,
        fontSize = 16.sp,
        lineHeight = 24.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.Default,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    labelLarge = TextStyle(
        fontFamily = FontFamily.Default,
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        letterSpacing = 0.1.sp,
    ),
    labelSmall = TextStyle(
        fontFamily = FontFamily.Default,
        fontWeight = FontWeight.Medium,
        fontSize = 11.sp,
        lineHeight = 16.sp,
        letterSpacing = 0.4.sp,
    ),
)

@Composable
fun NovaTheme(darkTheme: Boolean = true, content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkScheme else LightScheme,
        typography = NovaTypography,
        content = content,
    )
}
