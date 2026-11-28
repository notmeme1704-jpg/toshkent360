package uz.shaharnazorati.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val NavyDark = Color(0xFF08182E)
val NavyPrimary = Color(0xFF0C2340)
val NavySecondary = Color(0xFF133159)
val BlueAccent = Color(0xFF1D5FA7)
val LightBlueBg = Color(0xFFE7F0FB)
val LightBlueTint = Color(0xFFF3F8FE)
val PageBg = Color(0xFFF4F7FB)
val SuccessTeal = Color(0xFF0F766E)
val WarningAmber = Color(0xFFB45309)
val DangerRed = Color(0xFFB91C1C)

private val GovColorScheme = lightColorScheme(
    primary = NavyPrimary,
    onPrimary = Color.White,
    primaryContainer = LightBlueBg,
    onPrimaryContainer = NavyPrimary,
    secondary = BlueAccent,
    onSecondary = Color.White,
    secondaryContainer = LightBlueTint,
    onSecondaryContainer = NavySecondary,
    background = PageBg,
    onBackground = Color(0xFF0F172A),
    surface = Color.White,
    onSurface = Color(0xFF0F172A),
    error = DangerRed,
    onError = Color.White,
)

@Composable
fun ShaharNazoratiTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = GovColorScheme,
        content = content
    )
}
